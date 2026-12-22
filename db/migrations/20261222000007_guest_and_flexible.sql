-- =============================================================================
-- Migration 7: bookings without an account, and flexible bookings.
--
-- * Guests book with name + phone (email optional). They manage the booking
--   through a private link: only a SHA-256 hash of its token is stored.
-- * A booking can be marked flexible by the customer (or by staff for phone
--   bookings). Business staff may move flexible bookings; fixed ones can only
--   be moved by the customer.
-- =============================================================================

alter table public.appointments add column if not exists is_flexible boolean not null default false;
alter table public.appointments add column if not exists manage_token_hash text unique;
alter table public.business_settings add column if not exists allow_guest_booking boolean not null default true;

create index if not exists customers_guest_email_idx on public.customers (business_id, lower(email)) where user_id is null;
create index if not exists customers_guest_phone_idx on public.customers (business_id, phone) where user_id is null;

create or replace function public._token_hash(p_token text)
returns text
language sql immutable
set search_path = ''
as $$
  select encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;
revoke execute on function public._token_hash(text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Shared booking core: validates the business, service, slot and limits, then
-- inserts. Callers decide who the customer is.
-- -----------------------------------------------------------------------------
create or replace function public._create_customer_booking(
  p_business_id uuid,
  p_service_id  uuid,
  p_starts_at   timestamptz,
  p_employee_id uuid,
  p_notes       text,
  p_customer_id uuid,
  p_flexible    boolean,
  p_created_by  uuid
)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_business  public.businesses;
  v_service   public.services;
  v_settings  public.business_settings;
  v_employee  uuid;
  v_local_day date;
  v_id        uuid;
begin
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

  -- The requested employee, or the least-busy qualified one that day.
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

  if exists (
    select 1 from public.appointments a
    where a.customer_id = p_customer_id and a.status in ('pending', 'confirmed')
      and tstzrange(a.starts_at, a.ends_at, '[)')
          && tstzrange(p_starts_at, p_starts_at + make_interval(mins => v_service.duration_minutes), '[)')
  ) then
    raise exception 'Ya tienes una cita a esta hora' using errcode = 'P0001';
  end if;

  if (select count(*) from public.appointments a
      where a.customer_id = p_customer_id and a.status in ('pending', 'confirmed') and a.starts_at > now()) >= 10 then
    raise exception 'Alcanzaste el límite de reservas próximas en este negocio' using errcode = 'P0001';
  end if;

  begin
    insert into public.appointments (
      business_id, service_id, employee_id, customer_id, starts_at, ends_at, blocked_until,
      status, service_name, price_cents, currency, customer_notes, created_by, is_flexible
    ) values (
      p_business_id, p_service_id, v_employee, p_customer_id, p_starts_at,
      p_starts_at + make_interval(mins => v_service.duration_minutes),
      p_starts_at + make_interval(mins => v_service.duration_minutes + v_service.buffer_minutes),
      case when v_settings.auto_confirm then 'confirmed'::public.appointment_status
           else 'pending'::public.appointment_status end,
      v_service.name, v_service.price_cents, v_business.currency, coalesce(p_notes, ''), p_created_by,
      coalesce(p_flexible, false)
    )
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'Alguien acaba de reservar ese horario. Elige otra hora.'
      using errcode = 'P0001', hint = 'slot_unavailable';
  end;

  return v_id;
end;
$$;
revoke execute on function public._create_customer_booking(uuid, uuid, timestamptz, uuid, text, uuid, boolean, uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Booking by a signed-in customer (now with the flexible choice).
-- -----------------------------------------------------------------------------
drop function if exists public.book_appointment(uuid, uuid, timestamptz, uuid, text);

create or replace function public.book_appointment(
  p_business_id uuid,
  p_service_id  uuid,
  p_starts_at   timestamptz,
  p_employee_id uuid default null,
  p_notes       text default '',
  p_flexible    boolean default false
)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_profile  public.profiles;
  v_customer uuid;
begin
  if v_uid is null then
    raise exception 'Inicia sesión para reservar una cita' using errcode = '28000';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if not found or not v_profile.is_active then
    raise exception 'Tu cuenta no está activa' using errcode = '42501';
  end if;
  if not exists (select 1 from public.businesses where id = p_business_id and status = 'active') then
    raise exception 'Este negocio no acepta reservas' using errcode = 'P0001';
  end if;

  insert into public.customers (business_id, user_id, full_name, email, phone)
  values (p_business_id, v_uid, coalesce(nullif(v_profile.full_name, ''), v_profile.email), v_profile.email, v_profile.phone)
  on conflict (business_id, user_id) do update
    set email = coalesce(public.customers.email, excluded.email),
        phone = coalesce(public.customers.phone, excluded.phone)
  returning id into v_customer;

  return public._create_customer_booking(p_business_id, p_service_id, p_starts_at, p_employee_id, p_notes,
                                         v_customer, p_flexible, v_uid);
end;
$$;
revoke execute on function public.book_appointment(uuid, uuid, timestamptz, uuid, text, boolean) from public, anon;
grant execute on function public.book_appointment(uuid, uuid, timestamptz, uuid, text, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- Booking without an account. Returns the appointment and the private token
-- for its management link (shown once; only the hash is stored).
-- -----------------------------------------------------------------------------
create or replace function public.book_appointment_guest(
  p_business_id uuid,
  p_service_id  uuid,
  p_starts_at   timestamptz,
  p_employee_id uuid,
  p_notes       text,
  p_flexible    boolean,
  p_full_name   text,
  p_phone       text,
  p_email       text
)
returns table (appointment_id uuid, manage_token text)
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_name     text := btrim(coalesce(p_full_name, ''));
  v_phone    text := nullif(btrim(coalesce(p_phone, '')), '');
  v_email    text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_digits   text;
  v_settings public.business_settings;
  v_customer uuid;
  v_token    text;
  v_id       uuid;
begin
  if not exists (select 1 from public.businesses where id = p_business_id and status = 'active') then
    raise exception 'Este negocio no acepta reservas' using errcode = 'P0001';
  end if;
  select * into v_settings from public.business_settings where business_id = p_business_id;
  if not coalesce(v_settings.allow_guest_booking, false) then
    raise exception 'Este negocio solo acepta reservas con cuenta. Inicia sesión o crea una cuenta.' using errcode = 'P0001', hint = 'auth_required';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Escribe tu nombre' using errcode = '22023';
  end if;
  v_digits := regexp_replace(coalesce(v_phone, ''), '\D', '', 'g');
  if char_length(v_digits) < 7 or char_length(v_phone) > 40 then
    raise exception 'Escribe un teléfono válido' using errcode = '22023';
  end if;
  if v_email is not null and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254) then
    raise exception 'El correo no es válido' using errcode = '22023';
  end if;

  -- Reuse the guest customer record with the same email or phone at this business.
  select c.id into v_customer from public.customers c
  where c.business_id = p_business_id and c.user_id is null
    and ((v_email is not null and lower(c.email) = v_email)
         or regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') = v_digits)
  order by (v_email is not null and lower(c.email) = v_email) desc, c.created_at
  limit 1;

  if v_customer is null then
    insert into public.customers (business_id, full_name, email, phone)
    values (p_business_id, v_name, v_email, v_phone)
    returning id into v_customer;
  else
    update public.customers
    set phone = coalesce(phone, v_phone), email = coalesce(email, v_email)
    where id = v_customer;
  end if;

  -- Abuse limits for anonymous bookings.
  if (select count(*) from public.appointments a
      where a.customer_id = v_customer and a.status in ('pending', 'confirmed') and a.starts_at > now()) >= 3 then
    raise exception 'Ya tienes 3 citas próximas en este negocio. Gestiónalas desde sus enlaces o crea una cuenta.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.appointments a
      where a.business_id = p_business_id and a.created_by is null and a.created_at > now() - interval '10 minutes'
        and a.customer_id = v_customer) >= 3 then
    raise exception 'Demasiadas reservas seguidas. Espera unos minutos.' using errcode = 'P0001';
  end if;

  v_id := public._create_customer_booking(p_business_id, p_service_id, p_starts_at, p_employee_id, p_notes,
                                          v_customer, p_flexible, null);
  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  update public.appointments set manage_token_hash = public._token_hash(v_token) where id = v_id;

  appointment_id := v_id;
  manage_token := v_token;
  return next;
end;
$$;
revoke execute on function public.book_appointment_guest(uuid, uuid, timestamptz, uuid, text, boolean, text, text, text) from public;
grant execute on function public.book_appointment_guest(uuid, uuid, timestamptz, uuid, text, boolean, text, text, text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Booking by the business (phone / walk-in), with the flexible choice.
-- -----------------------------------------------------------------------------
drop function if exists public.create_business_appointment(uuid, uuid, uuid, uuid, timestamptz, text);

create or replace function public.create_business_appointment(
  p_business_id uuid,
  p_customer_id uuid,
  p_service_id  uuid,
  p_employee_id uuid,
  p_starts_at   timestamptz,
  p_notes       text default '',
  p_flexible    boolean default false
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
      status, service_name, price_cents, currency, customer_notes, created_by, is_flexible
    ) values (
      p_business_id, p_service_id, p_employee_id, p_customer_id, p_starts_at,
      p_starts_at + make_interval(mins => v_service.duration_minutes),
      p_starts_at + make_interval(mins => v_service.duration_minutes + v_service.buffer_minutes),
      'confirmed', v_service.name, v_service.price_cents, v_business.currency,
      coalesce(p_notes, ''), (select auth.uid()), coalesce(p_flexible, false)
    )
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'Ese horario se cruza con otra cita' using errcode = 'P0001', hint = 'slot_unavailable';
  end;
  return v_id;
end;
$$;
revoke execute on function public.create_business_appointment(uuid, uuid, uuid, uuid, timestamptz, text, boolean) from public, anon;
grant execute on function public.create_business_appointment(uuid, uuid, uuid, uuid, timestamptz, text, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- Rescheduling core. `p_as_staff` relaxes booking policies and allows another
-- professional, but only for flexible bookings.
-- -----------------------------------------------------------------------------
create or replace function public._reschedule(
  p_appointment_id uuid,
  p_starts_at      timestamptz,
  p_employee_id    uuid,
  p_as_staff       boolean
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
  v_employee uuid;
begin
  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if v_appt.status not in ('pending', 'confirmed') then
    raise exception 'Solo se pueden cambiar citas próximas' using errcode = 'P0001';
  end if;

  select * into v_business from public.businesses where id = v_appt.business_id;
  select * into v_settings from public.business_settings where business_id = v_appt.business_id;
  select * into v_service from public.services where id = v_appt.service_id;

  if p_as_staff then
    if not v_appt.is_flexible then
      raise exception 'Esta cita tiene horario fijo: solo el cliente puede cambiarla. Contacta con él o cancélala.'
        using errcode = 'P0001', hint = 'not_flexible';
    end if;
  else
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
      v_employee, v_appt.id, not p_as_staff) s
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
        status        = case when not p_as_staff and not v_settings.auto_confirm
                             then 'pending'::public.appointment_status else status end
    where id = p_appointment_id;
  exception when exclusion_violation then
    raise exception 'Ese horario se cruza con otra cita' using errcode = 'P0001', hint = 'slot_unavailable';
  end;
end;
$$;
revoke execute on function public._reschedule(uuid, timestamptz, uuid, boolean) from public, anon, authenticated;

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
  v_appt public.appointments;
begin
  select * into v_appt from public.appointments where id = p_appointment_id;
  if not found then
    raise exception 'No se encontró la cita' using errcode = 'P0002';
  end if;
  -- The customer moves their own booking under the business's policies;
  -- staff move it only if it is flexible.
  if public.is_own_customer_record(v_appt.customer_id) then
    perform public._reschedule(p_appointment_id, p_starts_at, p_employee_id, false);
  elsif public.is_business_member(v_appt.business_id) then
    perform public._reschedule(p_appointment_id, p_starts_at, p_employee_id, true);
  else
    raise exception 'No se encontró la cita' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.reschedule_appointment(uuid, timestamptz, uuid) from public, anon;
grant execute on function public.reschedule_appointment(uuid, timestamptz, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Guest self-service through the private link.
-- -----------------------------------------------------------------------------
create or replace function public.guest_appointment(p_token text)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id, 'status', a.status, 'starts_at', a.starts_at, 'ends_at', a.ends_at,
    'service_id', a.service_id, 'employee_id', a.employee_id, 'service_name', a.service_name,
    'price_cents', a.price_cents, 'currency', a.currency, 'customer_notes', a.customer_notes,
    'cancellation_reason', a.cancellation_reason, 'is_flexible', a.is_flexible,
    'customer_name', c.full_name,
    'employee_name', e.full_name,
    'business', jsonb_build_object(
      'id', b.id, 'name', b.name, 'slug', b.slug, 'timezone', b.timezone, 'logo_url', b.logo_url,
      'address_line', b.address_line, 'city', b.city, 'region', b.region, 'phone', b.phone,
      'cancellation_window_hours', s.cancellation_window_hours,
      'reschedule_window_hours', s.reschedule_window_hours))
  from public.appointments a
  join public.customers c on c.id = a.customer_id
  join public.businesses b on b.id = a.business_id
  join public.business_settings s on s.business_id = a.business_id
  left join public.employees e on e.id = a.employee_id
  where a.manage_token_hash = public._token_hash(p_token);
$$;
grant execute on function public.guest_appointment(text) to anon, authenticated;

create or replace function public.guest_cancel_appointment(p_token text, p_reason text default null)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_appt     public.appointments;
  v_settings public.business_settings;
begin
  select * into v_appt from public.appointments where manage_token_hash = public._token_hash(p_token) for update;
  if not found then
    raise exception 'No se encontró la cita' using errcode = 'P0002';
  end if;
  if v_appt.status not in ('pending', 'confirmed') then
    raise exception 'Esta cita ya no se puede cancelar' using errcode = 'P0001';
  end if;
  select * into v_settings from public.business_settings where business_id = v_appt.business_id;
  if v_appt.starts_at - now() < make_interval(hours => v_settings.cancellation_window_hours) then
    raise exception 'Las citas solo se pueden cancelar hasta % horas antes. Contacta con el negocio.',
      v_settings.cancellation_window_hours using errcode = 'P0001';
  end if;
  perform set_config('tempo.status_note', coalesce(left(p_reason, 500), ''), true);
  update public.appointments
  set status = 'cancelled', cancellation_reason = nullif(left(coalesce(p_reason, ''), 500), '')
  where id = v_appt.id;
end;
$$;
grant execute on function public.guest_cancel_appointment(text, text) to anon, authenticated;

create or replace function public.guest_reschedule_appointment(p_token text, p_starts_at timestamptz)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.appointments where manage_token_hash = public._token_hash(p_token);
  if v_id is null then
    raise exception 'No se encontró la cita' using errcode = 'P0002';
  end if;
  perform public._reschedule(v_id, p_starts_at, null, false);
end;
$$;
grant execute on function public.guest_reschedule_appointment(text, timestamptz) to anon, authenticated;

-- Tell the business when a guest changes or cancels (the change trigger only
-- notifies the business about signed-in customers).
create or replace function public.notify_guest_changes()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_customer public.customers;
  v_business public.businesses;
begin
  if new.manage_token_hash is null or (select auth.uid()) is not null then
    return new;
  end if;
  if new.status is not distinct from old.status and new.starts_at is not distinct from old.starts_at then
    return new;
  end if;
  select * into v_customer from public.customers where id = new.customer_id;
  select * into v_business from public.businesses where id = new.business_id;
  perform public.notify_business_members(
    new.business_id,
    case when new.starts_at is distinct from old.starts_at then 'appointment.rescheduled' else 'appointment.' || new.status::text end,
    case when new.starts_at is distinct from old.starts_at then 'El cliente cambió la hora de su reserva'
         when new.status = 'cancelled' then 'El cliente canceló su reserva'
         else 'El cliente actualizó su reserva' end,
    v_customer.full_name || ' — ' || new.service_name || ', ' || public.fecha_es(new.starts_at, v_business.timezone) || '.',
    '/dashboard/appointments?id=' || new.id);
  return new;
end;
$$;
revoke execute on function public.notify_guest_changes() from public, anon, authenticated;

drop trigger if exists appointments_guest_changes on public.appointments;
create trigger appointments_guest_changes after update on public.appointments
  for each row execute function public.notify_guest_changes();
