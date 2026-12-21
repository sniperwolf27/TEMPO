-- =============================================================================
-- Migration 3: scheduling engine, booking RPCs, business onboarding, analytics
--
-- Availability is computed in the database so the exact same rules are used
-- to *display* open times and to *validate* a booking. The exclusion
-- constraint on public.appointments is the final guard against races.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Core slot computation (internal — not callable through the API).
--
-- For a business-local calendar date, returns every bookable start time for
-- the service, per qualified employee, considering:
--   * business opening hours for that weekday
--   * the employee's weekly shift and break
--   * service duration (must end within the shift) and buffer time
--   * existing pending/confirmed appointments (including their buffers)
--   * holidays, time off and blocked periods (business-wide or per employee)
--   * minimum notice and maximum advance window (when p_enforce_policies)
-- All local times are converted with the business time zone, so DST is
-- handled by PostgreSQL's tz database.
-- -----------------------------------------------------------------------------
-- Spanish label for appointment statuses in user-facing messages.
create or replace function public.estado_cita_es(p public.appointment_status)
returns text language sql immutable set search_path = '' as $$
  select case p when 'pending' then 'pendiente' when 'confirmed' then 'confirmada' when 'completed' then 'completada'
                when 'cancelled' then 'cancelada' else 'no asistió' end;
$$;

create or replace function public._compute_slots(
  p_business_id uuid,
  p_service_id uuid,
  p_date date,
  p_employee_id uuid default null,
  p_exclude_appointment uuid default null,
  p_enforce_policies boolean default true
)
returns table (slot_start timestamptz, slot_end timestamptz, employee_id uuid)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_business public.businesses;
  v_service  public.services;
  v_settings public.business_settings;
  v_hours    public.business_hours;
  v_dow      smallint := extract(dow from p_date)::smallint;
  v_now      timestamptz := now();
  v_earliest timestamptz;
  v_duration interval;
  v_block    interval;
  v_step     interval;
begin
  select * into v_business from public.businesses where id = p_business_id;
  if not found or (p_enforce_policies and v_business.status <> 'active') then
    return;
  end if;

  select * into v_service from public.services where id = p_service_id and business_id = p_business_id;
  if not found or (p_enforce_policies and not v_service.is_active) then
    return;
  end if;

  select * into v_settings from public.business_settings where business_id = p_business_id;
  if not found then
    return;
  end if;

  select * into v_hours from public.business_hours where business_id = p_business_id and weekday = v_dow;
  if not found then
    return; -- closed on this weekday
  end if;

  v_earliest := v_now;
  if p_enforce_policies then
    v_earliest := v_now + make_interval(mins => v_settings.min_notice_minutes);
    if p_date > (v_now at time zone v_business.timezone)::date + v_settings.max_advance_days then
      return;
    end if;
  end if;

  v_duration := make_interval(mins => v_service.duration_minutes);
  v_block    := make_interval(mins => v_service.duration_minutes + v_service.buffer_minutes);
  v_step     := make_interval(mins => v_settings.slot_interval_minutes);

  return query
  with staff as (
    select e.id as emp_id,
           greatest(sch.start_time, v_hours.opens_at) as win_start,
           least(sch.end_time, v_hours.closes_at)     as win_end,
           sch.break_start, sch.break_end
    from public.employees e
    join public.employee_services es on es.employee_id = e.id and es.service_id = v_service.id
    join public.employee_schedules sch on sch.employee_id = e.id and sch.weekday = v_dow
    where e.business_id = p_business_id
      and e.is_active
      and (p_employee_id is null or e.id = p_employee_id)
  ),
  candidates as (
    select s.emp_id, t as local_start
    from staff s
    cross join lateral generate_series(
      p_date + s.win_start,
      p_date + s.win_end - v_duration,
      v_step
    ) as t
    where s.win_start < s.win_end
      and (s.break_start is null
           or not (t < p_date + s.break_end and t + v_duration > p_date + s.break_start))
  ),
  zoned as (
    select c.emp_id,
           (c.local_start at time zone v_business.timezone)                as s_start,
           ((c.local_start + v_duration) at time zone v_business.timezone) as s_end,
           ((c.local_start + v_block) at time zone v_business.timezone)    as s_block
    from candidates c
  )
  select z.s_start, z.s_end, z.emp_id
  from zoned z
  where z.s_start >= v_earliest
    and not exists (
      select 1 from public.appointments a
      where a.employee_id = z.emp_id
        and a.status in ('pending', 'confirmed')
        and a.id is distinct from p_exclude_appointment
        and tstzrange(a.starts_at, a.blocked_until, '[)') && tstzrange(z.s_start, z.s_block, '[)')
    )
    and not exists (
      select 1 from public.schedule_exceptions x
      where x.business_id = p_business_id
        and (x.employee_id is null or x.employee_id = z.emp_id)
        and tstzrange(x.starts_at, x.ends_at, '[)') && tstzrange(z.s_start, z.s_end, '[)')
    )
  order by z.s_start, z.emp_id;
end;
$$;

revoke execute on function public._compute_slots(uuid, uuid, date, uuid, uuid, boolean) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Public availability (customers / visitors). Always enforces booking policies.
-- -----------------------------------------------------------------------------
create or replace function public.get_available_slots(
  p_business_id uuid,
  p_service_id uuid,
  p_date date,
  p_employee_id uuid default null
)
returns table (slot_start timestamptz, slot_end timestamptz, employee_id uuid)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if p_employee_id is null and not exists (
    select 1 from public.business_settings where business_id = p_business_id and allow_any_professional
  ) then
    return;
  end if;
  return query select * from public._compute_slots(p_business_id, p_service_id, p_date, p_employee_id, null, true);
end;
$$;

-- Number of open slots per day in a range — drives the booking calendar.
create or replace function public.get_available_days(
  p_business_id uuid,
  p_service_id uuid,
  p_from date,
  p_days integer default 42,
  p_employee_id uuid default null
)
returns table (day date, slots integer)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_day date;
begin
  if p_days < 1 or p_days > 92 then
    raise exception 'El rango debe ser de 1 a 92 días' using errcode = '22023';
  end if;
  for v_day in select generate_series(p_from, p_from + (p_days - 1), interval '1 day')::date loop
    day := v_day;
    select count(distinct s.slot_start)::integer into slots
    from public.get_available_slots(p_business_id, p_service_id, v_day, p_employee_id) s;
    return next;
  end loop;
end;
$$;

-- Staff availability (calendar / manual bookings): business members only,
-- ignores minimum notice and advance window but never double-books.
create or replace function public.get_business_slots(
  p_business_id uuid,
  p_service_id uuid,
  p_date date,
  p_employee_id uuid default null,
  p_exclude_appointment uuid default null
)
returns table (slot_start timestamptz, slot_end timestamptz, employee_id uuid)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_business_member(p_business_id) then
    raise exception 'No tienes autorización para este negocio' using errcode = '42501';
  end if;
  return query select * from public._compute_slots(
    p_business_id, p_service_id, p_date, p_employee_id, p_exclude_appointment, false);
end;
$$;

-- -----------------------------------------------------------------------------
-- Booking (customer)
-- -----------------------------------------------------------------------------
create or replace function public.book_appointment(
  p_business_id uuid,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_employee_id uuid default null,
  p_notes text default ''
)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_uid       uuid := (select auth.uid());
  v_profile   public.profiles;
  v_business  public.businesses;
  v_service   public.services;
  v_settings  public.business_settings;
  v_employee  uuid;
  v_customer  uuid;
  v_local_day date;
  v_id        uuid;
begin
  if v_uid is null then
    raise exception 'Inicia sesión para reservar una cita' using errcode = '28000';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found or not v_profile.is_active then
    raise exception 'Tu cuenta no está activa' using errcode = '42501';
  end if;

  select * into v_business from public.businesses where id = p_business_id and status = 'active';
  if not found then
    raise exception 'Este negocio no acepta reservas' using errcode = 'P0001';
  end if;

  select * into v_service from public.services
  where id = p_service_id and business_id = p_business_id and is_active;
  if not found then
    raise exception 'Este servicio no está disponible' using errcode = 'P0001';
  end if;

  select * into v_settings from public.business_settings where business_id = p_business_id;
  if p_employee_id is null and not v_settings.allow_any_professional then
    raise exception 'Elige un profesional' using errcode = 'P0001';
  end if;

  if char_length(coalesce(p_notes, '')) > 1000 then
    raise exception 'La nota es demasiado larga' using errcode = '22001';
  end if;

  v_local_day := (p_starts_at at time zone v_business.timezone)::date;

  -- Pick the requested employee, or the least-busy qualified one that day.
  select s.employee_id into v_employee
  from public._compute_slots(p_business_id, p_service_id, v_local_day, p_employee_id, null, true) s
  where s.slot_start = p_starts_at
  order by (
    select count(*) from public.appointments a
    where a.employee_id = s.employee_id
      and a.status in ('pending', 'confirmed')
      and (a.starts_at at time zone v_business.timezone)::date = v_local_day
  ), s.employee_id
  limit 1;

  if v_employee is null then
    raise exception 'Ese horario ya no está disponible. Elige otra hora.'
      using errcode = 'P0001', hint = 'slot_unavailable';
  end if;

  -- Find or create this user's customer record for the business.
  insert into public.customers (business_id, user_id, full_name, email, phone)
  values (p_business_id, v_uid, coalesce(nullif(v_profile.full_name, ''), v_profile.email), v_profile.email, v_profile.phone)
  on conflict (business_id, user_id) do update
    set email = coalesce(public.customers.email, excluded.email),
        phone = coalesce(public.customers.phone, excluded.phone)
  returning id into v_customer;

  -- A customer cannot hold two overlapping bookings at the same business.
  if exists (
    select 1 from public.appointments a
    where a.customer_id = v_customer and a.status in ('pending', 'confirmed')
      and tstzrange(a.starts_at, a.ends_at, '[)')
          && tstzrange(p_starts_at, p_starts_at + make_interval(mins => v_service.duration_minutes), '[)')
  ) then
    raise exception 'Ya tienes una cita a esta hora' using errcode = 'P0001';
  end if;

  if (select count(*) from public.appointments a
      where a.customer_id = v_customer and a.status in ('pending', 'confirmed') and a.starts_at > now()) >= 10 then
    raise exception 'Alcanzaste el límite de reservas próximas en este negocio' using errcode = 'P0001';
  end if;

  begin
    insert into public.appointments (
      business_id, service_id, employee_id, customer_id, starts_at, ends_at, blocked_until,
      status, service_name, price_cents, currency, customer_notes, created_by
    ) values (
      p_business_id, p_service_id, v_employee, v_customer, p_starts_at,
      p_starts_at + make_interval(mins => v_service.duration_minutes),
      p_starts_at + make_interval(mins => v_service.duration_minutes + v_service.buffer_minutes),
      case when v_settings.auto_confirm then 'confirmed'::public.appointment_status
           else 'pending'::public.appointment_status end,
      v_service.name, v_service.price_cents, v_business.currency, coalesce(p_notes, ''), v_uid
    )
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'Alguien acaba de reservar ese horario. Elige otra hora.'
      using errcode = 'P0001', hint = 'slot_unavailable';
  end;

  return v_id;
end;
$$;

revoke execute on function public.book_appointment(uuid, uuid, timestamptz, uuid, text) from public, anon;
grant execute on function public.book_appointment(uuid, uuid, timestamptz, uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Manual booking by the business (phone / walk-in)
-- -----------------------------------------------------------------------------
create or replace function public.create_business_appointment(
  p_business_id uuid,
  p_customer_id uuid,
  p_service_id uuid,
  p_employee_id uuid,
  p_starts_at timestamptz,
  p_notes text default ''
)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_business public.businesses;
  v_service  public.services;
  v_id       uuid;
begin
  if not public.is_business_member(p_business_id) then
    raise exception 'No tienes autorización para este negocio' using errcode = '42501';
  end if;
  select * into v_business from public.businesses where id = p_business_id;
  select * into v_service from public.services where id = p_service_id and business_id = p_business_id;
  if not found then
    raise exception 'Servicio desconocido' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.customers where id = p_customer_id and business_id = p_business_id) then
    raise exception 'Cliente desconocido' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public._compute_slots(p_business_id, p_service_id,
      (p_starts_at at time zone v_business.timezone)::date, p_employee_id, null, false) s
    where s.slot_start = p_starts_at and s.employee_id = p_employee_id
  ) then
    raise exception 'Ese horario no está disponible para este profesional' using errcode = 'P0001', hint = 'slot_unavailable';
  end if;

  begin
    insert into public.appointments (
      business_id, service_id, employee_id, customer_id, starts_at, ends_at, blocked_until,
      status, service_name, price_cents, currency, customer_notes, created_by
    ) values (
      p_business_id, p_service_id, p_employee_id, p_customer_id, p_starts_at,
      p_starts_at + make_interval(mins => v_service.duration_minutes),
      p_starts_at + make_interval(mins => v_service.duration_minutes + v_service.buffer_minutes),
      'confirmed', v_service.name, v_service.price_cents, v_business.currency,
      coalesce(p_notes, ''), (select auth.uid())
    )
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'Ese horario se cruza con otra cita' using errcode = 'P0001', hint = 'slot_unavailable';
  end;
  return v_id;
end;
$$;

revoke execute on function public.create_business_appointment(uuid, uuid, uuid, uuid, timestamptz, text) from public, anon;
grant execute on function public.create_business_appointment(uuid, uuid, uuid, uuid, timestamptz, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Rescheduling (customer within policy window, or business staff)
-- -----------------------------------------------------------------------------
create or replace function public.reschedule_appointment(
  p_appointment_id uuid,
  p_starts_at timestamptz,
  p_employee_id uuid default null
)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_appt     public.appointments;
  v_business public.businesses;
  v_settings public.business_settings;
  v_service  public.services;
  v_is_staff boolean;
  v_employee uuid;
begin
  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if not found then
    raise exception 'No se encontró la cita' using errcode = 'P0002';
  end if;

  v_is_staff := public.is_business_member(v_appt.business_id);
  if not v_is_staff and not public.is_own_customer_record(v_appt.customer_id) then
    raise exception 'No se encontró la cita' using errcode = 'P0002';
  end if;

  if v_appt.status not in ('pending', 'confirmed') then
    raise exception 'Solo se pueden cambiar citas próximas' using errcode = 'P0001';
  end if;

  select * into v_business from public.businesses where id = v_appt.business_id;
  select * into v_settings from public.business_settings where business_id = v_appt.business_id;
  select * into v_service from public.services where id = v_appt.service_id;

  if not v_is_staff then
    if v_appt.starts_at - now() < make_interval(hours => v_settings.reschedule_window_hours) then
      raise exception 'Las citas solo se pueden cambiar hasta % horas antes', v_settings.reschedule_window_hours
        using errcode = 'P0001';
    end if;
    if p_employee_id is not null and p_employee_id <> v_appt.employee_id then
      raise exception 'Contacta con el negocio para cambiar de profesional' using errcode = 'P0001';
    end if;
  end if;

  v_employee := coalesce(p_employee_id, v_appt.employee_id);

  if not exists (
    select 1 from public._compute_slots(
      v_appt.business_id, v_appt.service_id,
      (p_starts_at at time zone v_business.timezone)::date,
      v_employee, v_appt.id, not v_is_staff) s
    where s.slot_start = p_starts_at and s.employee_id = v_employee
  ) then
    raise exception 'Ese horario no está disponible' using errcode = 'P0001', hint = 'slot_unavailable';
  end if;

  begin
    update public.appointments
    set starts_at     = p_starts_at,
        ends_at       = p_starts_at + make_interval(mins => v_service.duration_minutes),
        blocked_until = p_starts_at + make_interval(mins => v_service.duration_minutes + v_service.buffer_minutes),
        employee_id   = v_employee,
        status        = case when not v_is_staff and not v_settings.auto_confirm
                             then 'pending'::public.appointment_status else status end
    where id = p_appointment_id;
  exception when exclusion_violation then
    raise exception 'Ese horario se cruza con otra cita' using errcode = 'P0001', hint = 'slot_unavailable';
  end;
end;
$$;

revoke execute on function public.reschedule_appointment(uuid, timestamptz, uuid) from public, anon;
grant execute on function public.reschedule_appointment(uuid, timestamptz, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Cancellation (customer within policy window, or business staff)
-- -----------------------------------------------------------------------------
create or replace function public.cancel_appointment(
  p_appointment_id uuid,
  p_reason text default null
)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_appt     public.appointments;
  v_settings public.business_settings;
  v_is_staff boolean;
begin
  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if not found then
    raise exception 'No se encontró la cita' using errcode = 'P0002';
  end if;
  v_is_staff := public.is_business_member(v_appt.business_id);
  if not v_is_staff and not public.is_own_customer_record(v_appt.customer_id) then
    raise exception 'No se encontró la cita' using errcode = 'P0002';
  end if;
  if v_appt.status not in ('pending', 'confirmed') then
    raise exception 'Esta cita ya no se puede cancelar' using errcode = 'P0001';
  end if;
  if not v_is_staff then
    select * into v_settings from public.business_settings where business_id = v_appt.business_id;
    if v_appt.starts_at - now() < make_interval(hours => v_settings.cancellation_window_hours) then
      raise exception 'Las citas solo se pueden cancelar hasta % horas antes. Contacta con el negocio.',
        v_settings.cancellation_window_hours using errcode = 'P0001';
    end if;
  end if;

  perform set_config('tempo.status_note', coalesce(left(p_reason, 500), ''), true);
  update public.appointments
  set status = 'cancelled',
      cancellation_reason = nullif(left(coalesce(p_reason, ''), 500), '')
  where id = p_appointment_id;
end;
$$;

revoke execute on function public.cancel_appointment(uuid, text) from public, anon;
grant execute on function public.cancel_appointment(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Status workflow (business staff)
-- -----------------------------------------------------------------------------
create or replace function public.set_appointment_status(
  p_appointment_id uuid,
  p_status public.appointment_status,
  p_note text default null
)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_appt public.appointments;
  v_ok   boolean;
begin
  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if not found or not public.is_business_member(v_appt.business_id) then
    raise exception 'No se encontró la cita' using errcode = 'P0002';
  end if;
  if v_appt.status = p_status then
    return;
  end if;

  v_ok := case v_appt.status
    when 'pending'   then p_status in ('confirmed', 'cancelled')
    when 'confirmed' then p_status in ('completed', 'cancelled', 'no_show', 'pending')
    when 'completed' then p_status in ('no_show', 'confirmed')
    when 'no_show'   then p_status in ('completed', 'confirmed')
    when 'cancelled' then p_status in ('confirmed', 'pending')
  end;
  if not v_ok then
    raise exception 'No se puede pasar de % a %', public.estado_cita_es(v_appt.status), public.estado_cita_es(p_status) using errcode = 'P0001';
  end if;
  if p_status in ('completed', 'no_show') and v_appt.starts_at > now() then
    raise exception 'Una cita solo se puede marcar como % después de su hora de inicio', public.estado_cita_es(p_status)
      using errcode = 'P0001';
  end if;

  perform set_config('tempo.status_note', coalesce(left(p_note, 500), ''), true);
  begin
    update public.appointments
    set status = p_status,
        cancellation_reason = case when p_status = 'cancelled' then nullif(left(coalesce(p_note, ''), 500), '')
                                   else cancellation_reason end
    where id = p_appointment_id;
  exception when exclusion_violation then
    raise exception 'Ese horario acaba de ocuparse con otra cita' using errcode = 'P0001';
  end;
end;
$$;

revoke execute on function public.set_appointment_status(uuid, public.appointment_status, text) from public, anon;
grant execute on function public.set_appointment_status(uuid, public.appointment_status, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Business onboarding
-- -----------------------------------------------------------------------------
create or replace function public.create_business(
  p_name text,
  p_slug text,
  p_category_id uuid,
  p_timezone text,
  p_tagline text default '',
  p_city text default '',
  p_country text default '',
  p_currency text default 'USD'
)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_platform public.platform_settings;
  v_profile  public.profiles;
  v_id       uuid;
  v_day      smallint;
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión' using errcode = '28000';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if not found or not v_profile.is_active then
    raise exception 'Tu cuenta no está activa' using errcode = '42501';
  end if;
  select * into v_platform from public.platform_settings where id;
  if not v_platform.allow_business_signup and v_profile.role <> 'admin' then
    raise exception 'El registro de nuevos negocios está cerrado por ahora' using errcode = 'P0001';
  end if;
  if (select count(*) from public.businesses where owner_id = v_uid) >= 5 then
    raise exception 'Puedes tener como máximo 5 negocios' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.businesses where slug = lower(p_slug)) then
    raise exception 'Esa dirección web ya está en uso' using errcode = '23505', hint = 'slug_taken';
  end if;

  insert into public.businesses (owner_id, slug, name, tagline, category_id, timezone, city, country, currency, status)
  values (
    v_uid, lower(p_slug), p_name, coalesce(p_tagline, ''), p_category_id, p_timezone,
    coalesce(p_city, ''), coalesce(p_country, ''), upper(coalesce(p_currency, 'USD')),
    case when v_platform.require_business_approval and v_profile.role <> 'admin'
         then 'pending'::public.business_status else 'active'::public.business_status end
  )
  returning id into v_id;

  insert into public.business_members (business_id, user_id, role) values (v_id, v_uid, 'owner');
  insert into public.business_settings (business_id) values (v_id);

  -- Sensible default opening hours: Mon–Fri 09:00–17:00.
  for v_day in 1..5 loop
    insert into public.business_hours (business_id, weekday, opens_at, closes_at)
    values (v_id, v_day, '09:00', '17:00');
  end loop;

  if v_profile.role = 'customer' then
    update public.profiles set role = 'business_owner' where id = v_uid;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.create_business(text, text, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.create_business(text, text, uuid, text, text, text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Replace an employee's services and weekly schedule atomically.
-- -----------------------------------------------------------------------------
create or replace function public.save_employee_assignments(
  p_employee_id uuid,
  p_service_ids uuid[],
  p_schedule jsonb
)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_business uuid;
  v_row      jsonb;
begin
  select business_id into v_business from public.employees where id = p_employee_id;
  if v_business is null or not public.is_business_manager(v_business) then
    raise exception 'No tienes autorización para este negocio' using errcode = '42501';
  end if;

  if exists (select 1 from unnest(coalesce(p_service_ids, '{}')) sid
             where not exists (select 1 from public.services s where s.id = sid and s.business_id = v_business)) then
    raise exception 'Uno o más servicios no pertenecen a este negocio' using errcode = '23503';
  end if;

  delete from public.employee_services where employee_id = p_employee_id;
  insert into public.employee_services (business_id, employee_id, service_id)
  select distinct v_business, p_employee_id, sid from unnest(coalesce(p_service_ids, '{}')) sid;

  if p_schedule is not null then
    delete from public.employee_schedules where employee_id = p_employee_id;
    for v_row in select * from jsonb_array_elements(p_schedule) loop
      insert into public.employee_schedules (business_id, employee_id, weekday, start_time, end_time, break_start, break_end)
      values (
        v_business, p_employee_id,
        (v_row ->> 'weekday')::smallint,
        (v_row ->> 'start_time')::time,
        (v_row ->> 'end_time')::time,
        nullif(v_row ->> 'break_start', '')::time,
        nullif(v_row ->> 'break_end', '')::time
      );
    end loop;
  end if;
end;
$$;

revoke execute on function public.save_employee_assignments(uuid, uuid[], jsonb) from public, anon;
grant execute on function public.save_employee_assignments(uuid, uuid[], jsonb) to authenticated;

-- Replace a business's weekly opening hours atomically.
create or replace function public.save_business_hours(p_business_id uuid, p_hours jsonb)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_row jsonb;
begin
  if not public.is_business_manager(p_business_id) then
    raise exception 'No tienes autorización para este negocio' using errcode = '42501';
  end if;
  delete from public.business_hours where business_id = p_business_id;
  for v_row in select * from jsonb_array_elements(coalesce(p_hours, '[]'::jsonb)) loop
    insert into public.business_hours (business_id, weekday, opens_at, closes_at)
    values (p_business_id, (v_row ->> 'weekday')::smallint, (v_row ->> 'opens_at')::time, (v_row ->> 'closes_at')::time);
  end loop;
end;
$$;

revoke execute on function public.save_business_hours(uuid, jsonb) from public, anon;
grant execute on function public.save_business_hours(uuid, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- Analytics
-- -----------------------------------------------------------------------------
create or replace function public.business_analytics(
  p_business_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_tz     text;
  v_result jsonb;
begin
  if not (public.is_business_member(p_business_id) or public.is_admin()) then
    raise exception 'No tienes autorización para este negocio' using errcode = '42501';
  end if;
  select timezone into v_tz from public.businesses where id = p_business_id;

  with appts as (
    select a.*, (a.starts_at at time zone v_tz)::date as local_day
    from public.appointments a
    where a.business_id = p_business_id and a.starts_at >= p_from and a.starts_at < p_to
  ),
  days as (
    select d::date as day
    from generate_series((p_from at time zone v_tz)::date, ((p_to - interval '1 second') at time zone v_tz)::date, interval '1 day') d
  )
  select jsonb_build_object(
    'totals', (
      select jsonb_build_object(
        'appointments', count(*),
        'pending',   count(*) filter (where status = 'pending'),
        'confirmed', count(*) filter (where status = 'confirmed'),
        'completed', count(*) filter (where status = 'completed'),
        'cancelled', count(*) filter (where status = 'cancelled'),
        'no_show',   count(*) filter (where status = 'no_show'),
        'revenue_cents', coalesce(sum(price_cents) filter (where status = 'completed'), 0),
        'projected_cents', coalesce(sum(price_cents) filter (where status in ('pending', 'confirmed')), 0),
        'customers', count(distinct customer_id) filter (where status <> 'cancelled'),
        'booked_minutes', coalesce(sum(extract(epoch from ends_at - starts_at) / 60)
                            filter (where status in ('confirmed', 'completed', 'pending')), 0)::integer
      ) from appts
    ),
    'new_customers', (
      select count(*) from public.customers c
      where c.business_id = p_business_id and c.created_at >= p_from and c.created_at < p_to
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day,
        'appointments', (select count(*) from appts a where a.local_day = d.day and a.status <> 'cancelled'),
        'completed', (select count(*) from appts a where a.local_day = d.day and a.status = 'completed'),
        'cancelled', (select count(*) from appts a where a.local_day = d.day and a.status in ('cancelled', 'no_show')),
        'revenue_cents', (select coalesce(sum(price_cents), 0) from appts a where a.local_day = d.day and a.status = 'completed')
      ) order by d.day), '[]'::jsonb)
      from days d
    ),
    'services', (
      select coalesce(jsonb_agg(row_to_json(t) order by t.appointments desc), '[]'::jsonb) from (
        select a.service_id as id, max(a.service_name) as name,
               count(*) filter (where a.status <> 'cancelled') as appointments,
               coalesce(sum(a.price_cents) filter (where a.status = 'completed'), 0) as revenue_cents
        from appts a group by a.service_id
      ) t
    ),
    'employees', (
      select coalesce(jsonb_agg(row_to_json(t) order by t.appointments desc), '[]'::jsonb) from (
        select e.id, e.full_name as name, e.color,
               count(a.id) filter (where a.status <> 'cancelled') as appointments,
               count(a.id) filter (where a.status = 'completed') as completed,
               count(a.id) filter (where a.status = 'no_show') as no_shows,
               coalesce(sum(a.price_cents) filter (where a.status = 'completed'), 0) as revenue_cents,
               coalesce(sum(extract(epoch from a.ends_at - a.starts_at) / 60)
                        filter (where a.status in ('confirmed', 'completed', 'pending')), 0)::integer as booked_minutes
        from public.employees e
        left join appts a on a.employee_id = e.id
        where e.business_id = p_business_id
        group by e.id
      ) t
    ),
    'weekdays', (
      select coalesce(jsonb_agg(jsonb_build_object('weekday', w, 'appointments',
        (select count(*) from appts a where extract(dow from a.local_day) = w and a.status <> 'cancelled')) order by w), '[]'::jsonb)
      from generate_series(0, 6) w
    ),
    'hours', (
      select coalesce(jsonb_agg(jsonb_build_object('hour', h, 'appointments',
        (select count(*) from appts a where extract(hour from a.starts_at at time zone v_tz) = h and a.status <> 'cancelled')) order by h), '[]'::jsonb)
      from generate_series(0, 23) h
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke execute on function public.business_analytics(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.business_analytics(uuid, timestamptz, timestamptz) to authenticated;

-- Money is never summed across currencies: totals are reported per currency
-- and the money series uses one currency (p_currency, else the platform default).
create or replace function public.platform_analytics(p_from timestamptz, p_to timestamptz, p_currency text default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_currency text;
begin
  if not public.is_admin() then
    raise exception 'Solo para administradores' using errcode = '42501';
  end if;
  v_currency := upper(coalesce(nullif(p_currency, ''), (select default_currency from public.platform_settings limit 1), 'USD'));

  with appts as (
    select a.* from public.appointments a where a.starts_at >= p_from and a.starts_at < p_to
  ),
  days as (
    select d::date as day from generate_series(p_from::date, (p_to - interval '1 second')::date, interval '1 day') d
  )
  select jsonb_build_object(
    'businesses', (select jsonb_build_object(
        'total', count(*),
        'active', count(*) filter (where status = 'active'),
        'pending', count(*) filter (where status = 'pending'),
        'suspended', count(*) filter (where status = 'suspended'),
        'deactivated', count(*) filter (where status = 'deactivated'),
        'new', count(*) filter (where created_at >= p_from and created_at < p_to))
      from public.businesses),
    'users', (select jsonb_build_object(
        'total', count(*),
        'customers', count(*) filter (where role = 'customer'),
        'business_owners', count(*) filter (where role = 'business_owner'),
        'admins', count(*) filter (where role = 'admin'),
        'inactive', count(*) filter (where not is_active),
        'new', count(*) filter (where created_at >= p_from and created_at < p_to))
      from public.profiles),
    'appointments', (select jsonb_build_object(
        'total', count(*),
        'pending', count(*) filter (where status = 'pending'),
        'confirmed', count(*) filter (where status = 'confirmed'),
        'completed', count(*) filter (where status = 'completed'),
        'cancelled', count(*) filter (where status = 'cancelled'),
        'no_show', count(*) filter (where status = 'no_show'),
        'currency', v_currency,
        'gmv_cents', coalesce(sum(price_cents) filter (where status = 'completed' and currency = v_currency), 0))
      from appts),
    'gmv_by_currency', (select coalesce(jsonb_agg(jsonb_build_object('currency', t.currency, 'cents', t.cents, 'completed', t.completed)
        order by t.cents desc), '[]'::jsonb) from (
        select currency, sum(price_cents) as cents, count(*) as completed
        from appts where status = 'completed' group by currency) t),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day,
        'appointments', (select count(*) from appts a where a.starts_at::date = d.day and a.status <> 'cancelled'),
        'signups', (select count(*) from public.profiles p where p.created_at::date = d.day),
        'gmv_cents', (select coalesce(sum(price_cents), 0) from appts a
                      where a.starts_at::date = d.day and a.status = 'completed' and a.currency = v_currency)
      ) order by d.day), '[]'::jsonb) from days d),
    'categories', (select coalesce(jsonb_agg(row_to_json(t) order by t.appointments desc), '[]'::jsonb) from (
        select c.id, c.name,
               (select count(*) from public.businesses b where b.category_id = c.id) as businesses,
               (select count(*) from appts a join public.businesses b on b.id = a.business_id
                where b.category_id = c.id and a.status <> 'cancelled') as appointments
        from public.business_categories c) t),
    'top_businesses', (select coalesce(jsonb_agg(row_to_json(t) order by t.appointments desc), '[]'::jsonb) from (
        select b.id, b.name, b.slug, b.currency,
               count(a.id) filter (where a.status <> 'cancelled') as appointments,
               coalesce(sum(a.price_cents) filter (where a.status = 'completed'), 0) as revenue_cents
        from public.businesses b left join appts a on a.business_id = b.id
        group by b.id order by 5 desc limit 8) t)
  ) into v_result;
  return v_result;
end;
$$;

revoke execute on function public.platform_analytics(timestamptz, timestamptz, text) from public, anon;
grant execute on function public.platform_analytics(timestamptz, timestamptz, text) to authenticated;

-- Helper functions used by RLS do not need to be callable by anonymous users
-- directly, but they must remain executable for policy evaluation.
revoke execute on function public.notify_business_members(uuid, text, text, text, text) from public, anon, authenticated;
