-- =============================================================================
-- Migration 2: identity sync, authorization helpers, guards, Row Level Security
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Authorization helpers. SECURITY DEFINER so they can be used inside RLS
-- policies without recursive policy evaluation. They only ever answer
-- questions about the *calling* user (auth.uid()).
-- -----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and is_active
  );
$$;

create or replace function public.is_business_member(p_business_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members m
    join public.profiles p on p.id = m.user_id
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and p.is_active
  );
$$;

create or replace function public.is_business_manager(p_business_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members m
    join public.profiles p on p.id = m.user_id
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'manager')
      and p.is_active
  );
$$;

create or replace function public.is_business_public(p_business_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.businesses where id = p_business_id and status = 'active');
$$;

-- True when the customer record belongs to the calling platform user.
create or replace function public.is_own_customer_record(p_customer_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.customers
    where id = p_customer_id and user_id = (select auth.uid())
  );
$$;

create or replace function public.shares_business_with(p_profile_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members mine
    join public.business_members theirs on theirs.business_id = mine.business_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_profile_id
  );
$$;

-- True when the statement comes straight from the Data API (a signed-in or
-- anonymous client), as opposed to a SECURITY DEFINER function or migration.
create or replace function public.is_api_request()
returns boolean
language sql stable
set search_path = ''
as $$
  select current_user in ('authenticated', 'anon');
$$;

create or replace function public.is_valid_timezone(p_tz text)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz);
$$;

-- -----------------------------------------------------------------------------
-- Profile provisioning: every auth user gets a profile.
-- The requested account type is read from signup metadata, but can never
-- produce an admin.
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, phone, role, timezone)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    case when new.raw_user_meta_data ->> 'account_type' = 'business'
         then 'business_owner'::public.platform_role
         else 'customer'::public.platform_role end,
    coalesce(nullif(new.raw_user_meta_data ->> 'timezone', ''), 'UTC')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profile email in sync when the auth email changes.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- -----------------------------------------------------------------------------
-- Guards against privilege escalation through the Data API.
-- -----------------------------------------------------------------------------
create or replace function public.profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_api_request() and not public.is_admin() then
    if new.role is distinct from old.role
       or new.is_active is distinct from old.is_active
       or new.email is distinct from old.email
       or new.id is distinct from old.id then
      raise exception 'No puedes cambiar estos datos del perfil'
        using errcode = '42501';
    end if;
  end if;
  if public.is_api_request() and public.is_admin() and old.id = (select auth.uid())
     and (new.role <> 'admin' or not new.is_active) then
    raise exception 'Los administradores no pueden quitarse el rol ni desactivarse a sí mismos'
      using errcode = '42501';
  end if;
  if not public.is_valid_timezone(new.timezone) then
    raise exception 'Zona horaria desconocida: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

create or replace function public.businesses_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and public.is_api_request() and not public.is_admin() then
    if new.status is distinct from old.status
       or new.status_reason is distinct from old.status_reason
       or new.owner_id is distinct from old.owner_id
       or new.id is distinct from old.id then
      raise exception 'Solo los administradores pueden cambiar el estado o el dueño de un negocio'
        using errcode = '42501';
    end if;
  end if;
  if not public.is_valid_timezone(new.timezone) then
    raise exception 'Zona horaria desconocida: %', new.timezone using errcode = '22023';
  end if;
  new.slug := lower(new.slug);
  return new;
end;
$$;

create trigger businesses_guard before insert or update on public.businesses
  for each row execute function public.businesses_guard();

-- Tenant consistency for rows that reference a business-scoped parent.
create or replace function public.employee_services_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.employees where id = new.employee_id and business_id = new.business_id)
     or not exists (select 1 from public.services where id = new.service_id and business_id = new.business_id) then
    raise exception 'El profesional y el servicio deben ser del mismo negocio' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger employee_services_guard before insert or update on public.employee_services
  for each row execute function public.employee_services_guard();

-- -----------------------------------------------------------------------------
-- Appointment status history + notifications
-- -----------------------------------------------------------------------------
create or replace function public.notify_business_members(
  p_business_id uuid, p_type text, p_title text, p_body text, p_link text
) returns void
language sql security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, business_id, type, title, body, link)
  select m.user_id, p_business_id, p_type, p_title, p_body, p_link
  from public.business_members m
  where m.business_id = p_business_id and m.user_id is distinct from (select auth.uid());
$$;

-- Spanish date label for notifications, e.g. "lun 21 dic a las 3:00 PM".
-- Built by hand so it does not depend on the server's lc_time setting.
create or replace function public.fecha_es(p_ts timestamptz, p_tz text)
returns text
language sql stable
set search_path = ''
as $$
  select (array['dom','lun','mar','mié','jue','vie','sáb'])[extract(dow from p_ts at time zone p_tz)::int + 1]
      || ' ' || extract(day from p_ts at time zone p_tz)::int
      || ' ' || (array['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'])[extract(month from p_ts at time zone p_tz)::int]
      || ' a las ' || to_char(p_ts at time zone p_tz, 'FMHH12:MI AM');
$$;

create or replace function public.appointment_after_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_business   public.businesses;
  v_customer   public.customers;
  v_when       text;
  v_actor      uuid := (select auth.uid());
begin
  select * into v_business from public.businesses where id = new.business_id;
  select * into v_customer from public.customers where id = new.customer_id;
  v_when := public.fecha_es(new.starts_at, v_business.timezone);

  if tg_op = 'INSERT' then
    insert into public.appointment_status_history (appointment_id, business_id, from_status, to_status, changed_by, note)
    values (new.id, new.business_id, null, new.status, v_actor, 'Cita creada');

    perform public.notify_business_members(
      new.business_id, 'appointment.created',
      'Nueva reserva: ' || new.service_name,
      v_customer.full_name || ' reservó ' || new.service_name || ' para el ' || v_when || '.',
      '/dashboard/appointments?id=' || new.id
    );
    if v_customer.user_id is not null and v_customer.user_id is distinct from v_actor then
      insert into public.notifications (user_id, business_id, type, title, body, link)
      values (v_customer.user_id, new.business_id, 'appointment.created',
              'Nueva cita en ' || v_business.name,
              new.service_name || ' el ' || v_when || '.', '/account/appointments');
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.appointment_status_history (appointment_id, business_id, from_status, to_status, changed_by, note)
    values (new.id, new.business_id, old.status, new.status, v_actor,
            nullif(current_setting('tempo.status_note', true), ''));
  end if;

  if new.status is distinct from old.status or new.starts_at is distinct from old.starts_at then
    -- Tell the customer about changes they did not make themselves.
    if v_customer.user_id is not null and v_customer.user_id is distinct from v_actor then
      insert into public.notifications (user_id, business_id, type, title, body, link)
      values (
        v_customer.user_id, new.business_id,
        case when new.starts_at is distinct from old.starts_at then 'appointment.rescheduled'
             else 'appointment.' || new.status::text end,
        case
          when new.starts_at is distinct from old.starts_at then 'Tu cita cambió de hora'
          when new.status = 'confirmed' then 'Cita confirmada'
          when new.status = 'cancelled' then 'Cita cancelada'
          when new.status = 'completed' then 'Gracias por visitar ' || v_business.name
          when new.status = 'no_show' then 'Cita perdida'
          else 'Cita actualizada' end,
        new.service_name || ' en ' || v_business.name || ' — ' || v_when || '.',
        '/account/appointments'
      );
    end if;
    -- Tell the business about changes made by the customer.
    if v_customer.user_id is not null and v_customer.user_id = v_actor then
      perform public.notify_business_members(
        new.business_id,
        case when new.starts_at is distinct from old.starts_at then 'appointment.rescheduled'
             else 'appointment.' || new.status::text end,
        case when new.starts_at is distinct from old.starts_at then 'El cliente cambió la hora de su reserva'
             when new.status = 'cancelled' then 'El cliente canceló su reserva'
             else 'El cliente actualizó su reserva' end,
        v_customer.full_name || ' — ' || new.service_name || ', ' || v_when || '.',
        '/dashboard/appointments?id=' || new.id
      );
    end if;
  end if;
  return new;
end;
$$;

create trigger appointments_after_insert after insert on public.appointments
  for each row execute function public.appointment_after_change();
create trigger appointments_after_update after update on public.appointments
  for each row execute function public.appointment_after_change();

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.profiles                   enable row level security;
alter table public.platform_settings          enable row level security;
alter table public.business_categories        enable row level security;
alter table public.businesses                 enable row level security;
alter table public.business_members           enable row level security;
alter table public.business_settings          enable row level security;
alter table public.business_hours             enable row level security;
alter table public.services                   enable row level security;
alter table public.employees                  enable row level security;
alter table public.employee_services          enable row level security;
alter table public.employee_schedules         enable row level security;
alter table public.schedule_exceptions        enable row level security;
alter table public.customers                  enable row level security;
alter table public.appointments               enable row level security;
alter table public.appointment_status_history enable row level security;
alter table public.notifications              enable row level security;

-- profiles --------------------------------------------------------------------
create policy "profiles: read own, teammates, or as admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_admin() or public.shares_business_with(id));
create policy "profiles: update own or as admin" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());

-- platform_settings -----------------------------------------------------------
create policy "platform_settings: public read" on public.platform_settings
  for select to anon, authenticated using (true);
create policy "platform_settings: admin update" on public.platform_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- business_categories ---------------------------------------------------------
create policy "categories: public read active" on public.business_categories
  for select to anon, authenticated using (is_active or public.is_admin());
create policy "categories: admin insert" on public.business_categories
  for insert to authenticated with check (public.is_admin());
create policy "categories: admin update" on public.business_categories
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "categories: admin delete" on public.business_categories
  for delete to authenticated using (public.is_admin());

-- businesses ------------------------------------------------------------------
-- Creation goes through public.create_business(); there is no insert policy.
create policy "businesses: public read active, members and admins read all" on public.businesses
  for select to anon, authenticated
  using (status = 'active' or public.is_business_member(id) or public.is_admin());
create policy "businesses: managers and admins update" on public.businesses
  for update to authenticated
  using (public.is_business_manager(id) or public.is_admin())
  with check (public.is_business_manager(id) or public.is_admin());

-- business_members ------------------------------------------------------------
create policy "members: read own business teams" on public.business_members
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_business_member(business_id) or public.is_admin());

-- business_settings / business_hours --------------------------------------------
create policy "business_settings: public read" on public.business_settings
  for select to anon, authenticated
  using (public.is_business_public(business_id) or public.is_business_member(business_id) or public.is_admin());
create policy "business_settings: managers update" on public.business_settings
  for update to authenticated
  using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));

create policy "business_hours: public read" on public.business_hours
  for select to anon, authenticated
  using (public.is_business_public(business_id) or public.is_business_member(business_id) or public.is_admin());
create policy "business_hours: managers insert" on public.business_hours
  for insert to authenticated with check (public.is_business_manager(business_id));
create policy "business_hours: managers update" on public.business_hours
  for update to authenticated
  using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));
create policy "business_hours: managers delete" on public.business_hours
  for delete to authenticated using (public.is_business_manager(business_id));

-- services --------------------------------------------------------------------
create policy "services: public read active" on public.services
  for select to anon, authenticated
  using ((is_active and public.is_business_public(business_id))
         or public.is_business_member(business_id) or public.is_admin());
create policy "services: managers insert" on public.services
  for insert to authenticated with check (public.is_business_manager(business_id));
create policy "services: managers update" on public.services
  for update to authenticated
  using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));
create policy "services: managers delete" on public.services
  for delete to authenticated using (public.is_business_manager(business_id));

-- employees -------------------------------------------------------------------
create policy "employees: public read active" on public.employees
  for select to anon, authenticated
  using ((is_active and public.is_business_public(business_id))
         or public.is_business_member(business_id) or public.is_admin());
create policy "employees: managers insert" on public.employees
  for insert to authenticated with check (public.is_business_manager(business_id));
create policy "employees: managers update" on public.employees
  for update to authenticated
  using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));
create policy "employees: managers delete" on public.employees
  for delete to authenticated using (public.is_business_manager(business_id));

-- employee_services -----------------------------------------------------------
create policy "employee_services: public read" on public.employee_services
  for select to anon, authenticated
  using (public.is_business_public(business_id) or public.is_business_member(business_id) or public.is_admin());
create policy "employee_services: managers insert" on public.employee_services
  for insert to authenticated with check (public.is_business_manager(business_id));
create policy "employee_services: managers delete" on public.employee_services
  for delete to authenticated using (public.is_business_manager(business_id));

-- employee_schedules ----------------------------------------------------------
create policy "employee_schedules: public read" on public.employee_schedules
  for select to anon, authenticated
  using (public.is_business_public(business_id) or public.is_business_member(business_id) or public.is_admin());
create policy "employee_schedules: managers insert" on public.employee_schedules
  for insert to authenticated with check (public.is_business_manager(business_id));
create policy "employee_schedules: managers update" on public.employee_schedules
  for update to authenticated
  using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));
create policy "employee_schedules: managers delete" on public.employee_schedules
  for delete to authenticated using (public.is_business_manager(business_id));

-- schedule_exceptions (private to the business) -------------------------------
create policy "schedule_exceptions: members read" on public.schedule_exceptions
  for select to authenticated
  using (public.is_business_member(business_id) or public.is_admin());
create policy "schedule_exceptions: managers insert" on public.schedule_exceptions
  for insert to authenticated with check (public.is_business_manager(business_id));
create policy "schedule_exceptions: managers update" on public.schedule_exceptions
  for update to authenticated
  using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));
create policy "schedule_exceptions: managers delete" on public.schedule_exceptions
  for delete to authenticated using (public.is_business_manager(business_id));

-- customers (private to the business — includes internal notes) ---------------
create policy "customers: members read" on public.customers
  for select to authenticated
  using (public.is_business_member(business_id) or public.is_admin());
create policy "customers: managers insert" on public.customers
  for insert to authenticated with check (public.is_business_manager(business_id));
create policy "customers: managers update" on public.customers
  for update to authenticated
  using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));
create policy "customers: managers delete" on public.customers
  for delete to authenticated using (public.is_business_manager(business_id));

-- appointments: read-only through the API; all writes go through validated RPCs.
create policy "appointments: members, admins and the customer read" on public.appointments
  for select to authenticated
  using (public.is_business_member(business_id) or public.is_admin()
         or public.is_own_customer_record(customer_id));

create policy "appointment_history: members, admins and the customer read" on public.appointment_status_history
  for select to authenticated
  using (public.is_business_member(business_id) or public.is_admin()
         or exists (select 1 from public.appointments a
                    where a.id = appointment_id and public.is_own_customer_record(a.customer_id)));

-- notifications ---------------------------------------------------------------
create policy "notifications: read own" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "notifications: update own" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notifications: delete own" on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));

-- Notifications may only have read_at changed by their owner.
revoke update on public.notifications from authenticated, anon;
grant update (read_at) on public.notifications to authenticated;

-- Appointments and history are written exclusively by SECURITY DEFINER functions.
revoke insert, update, delete on public.appointments from authenticated, anon;
revoke insert, update, delete on public.appointment_status_history from authenticated, anon;
revoke insert, update, delete on public.notifications from anon;
revoke insert on public.notifications from authenticated;
revoke insert, delete on public.businesses from authenticated, anon;
revoke insert, delete on public.business_members from authenticated, anon;
revoke update on public.business_members from authenticated, anon;
revoke insert, delete on public.business_settings from authenticated, anon;
revoke insert, delete on public.profiles from authenticated, anon;
revoke insert, delete on public.platform_settings from authenticated, anon;

-- Anonymous visitors never write anything.
revoke insert, update, delete on all tables in schema public from anon;

-- =============================================================================
-- Storage: public media buckets with tenant-scoped write access.
-- Paths: business-media/{business_id}/..., avatars/{user_id}/...
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('business-media', 'business-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do nothing;

create policy "business-media: public read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'business-media');
create policy "business-media: managers write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'business-media' and exists (
    select 1 from public.business_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner', 'manager')
      and m.business_id::text = (storage.foldername(name))[1]));
create policy "business-media: managers update" on storage.objects
  for update to authenticated
  using (bucket_id = 'business-media' and exists (
    select 1 from public.business_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner', 'manager')
      and m.business_id::text = (storage.foldername(name))[1]));
create policy "business-media: managers delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'business-media' and exists (
    select 1 from public.business_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner', 'manager')
      and m.business_id::text = (storage.foldername(name))[1]));

create policy "avatars: public read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'avatars');
create policy "avatars: owner write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
