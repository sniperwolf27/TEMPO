-- =============================================================================
-- Migration 8: what a business needs before it pays.
--
--   * Email outbox: appointment changes queue emails that a background worker
--     sends (customer confirmations, reminders, business alerts, review asks).
--   * Several private links per appointment (each email can carry its own).
--   * Reviews, photo gallery, brand colour, WhatsApp / Instagram.
--   * Team invitations, calendar feeds, login throttling, account deletion.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Private appointment links
-- -----------------------------------------------------------------------------
create table if not exists public.appointment_links (
  token_hash     text primary key,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  created_at     timestamptz not null default now()
);
create index if not exists appointment_links_appt_idx on public.appointment_links (appointment_id);
alter table public.appointment_links enable row level security;
-- No policies: only security-definer functions read or write it.

insert into public.appointment_links (token_hash, appointment_id, created_at)
select manage_token_hash, id, created_at from public.appointments where manage_token_hash is not null
on conflict do nothing;

create or replace function public._appointment_by_token(p_token text)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select appointment_id from public.appointment_links where token_hash = public._token_hash(coalesce(p_token, ''));
$$;
revoke execute on function public._appointment_by_token(text) from public, anon, authenticated;

-- Creates a new private link for an appointment and returns its token.
create or replace function public.issue_appointment_link(p_appointment_id uuid)
returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into public.appointment_links (token_hash, appointment_id) values (public._token_hash(v_token), p_appointment_id);
  return v_token;
end;
$$;
revoke execute on function public.issue_appointment_link(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Business profile additions
-- -----------------------------------------------------------------------------
alter table public.businesses add column if not exists brand_color text
  check (brand_color is null or brand_color ~ '^#[0-9a-f]{6}$');
alter table public.businesses add column if not exists whatsapp text
  check (whatsapp is null or char_length(whatsapp) <= 40);
alter table public.businesses add column if not exists instagram text
  check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$');

alter table public.business_settings add column if not exists reminder_hours integer not null default 24
  check (reminder_hours between 0 and 168);
alter table public.business_settings add column if not exists email_new_bookings boolean not null default true;

alter table public.appointments add column if not exists reminder_sent_at timestamptz;

-- A moved appointment gets a fresh reminder.
create or replace function public.appointments_reset_reminder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.starts_at is distinct from old.starts_at then
    new.reminder_sent_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists appointments_reset_reminder on public.appointments;
create trigger appointments_reset_reminder before update on public.appointments
  for each row execute function public.appointments_reset_reminder();

-- Times in 24-hour format for European businesses, 12-hour elsewhere.
create or replace function public.fecha_es(p_ts timestamptz, p_tz text)
returns text
language sql stable
set search_path = ''
as $$
  select (array['dom','lun','mar','mié','jue','vie','sáb'])[extract(dow from p_ts at time zone p_tz)::int + 1]
      || ' ' || extract(day from p_ts at time zone p_tz)::int
      || ' ' || (array['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'])[extract(month from p_ts at time zone p_tz)::int]
      || ' a las '
      || case when p_tz like 'Europe/%' or p_tz like 'Atlantic/%'
              then to_char(p_ts at time zone p_tz, 'HH24:MI')
              else to_char(p_ts at time zone p_tz, 'FMHH12:MI AM') end;
$$;

-- -----------------------------------------------------------------------------
-- Photo gallery
-- -----------------------------------------------------------------------------
create table if not exists public.business_photos (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  url         text not null check (char_length(url) <= 500),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists business_photos_business_idx on public.business_photos (business_id, sort_order, created_at);
alter table public.business_photos enable row level security;

drop policy if exists business_photos_read on public.business_photos;
create policy business_photos_read on public.business_photos for select
  using (public.is_business_public(business_id) or public.is_business_member(business_id) or public.is_admin());
drop policy if exists business_photos_write on public.business_photos;
create policy business_photos_write on public.business_photos for all
  using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

create or replace function public.business_photos_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.business_photos where business_id = new.business_id) >= 12 then
    raise exception 'Puedes subir hasta 12 fotos' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists business_photos_limit on public.business_photos;
create trigger business_photos_limit before insert on public.business_photos
  for each row execute function public.business_photos_limit();

-- -----------------------------------------------------------------------------
-- Reviews (one per completed appointment, through its private link)
-- -----------------------------------------------------------------------------
create table if not exists public.reviews (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  appointment_id uuid not null unique references public.appointments (id) on delete cascade,
  author_name    text not null check (char_length(author_name) between 1 and 60),
  service_name   text not null default '',
  rating         integer not null check (rating between 1 and 5),
  comment        text not null default '' check (char_length(comment) <= 1000),
  is_hidden      boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists reviews_business_idx on public.reviews (business_id, created_at desc);
alter table public.reviews enable row level security;

drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews for select
  using ((not is_hidden and public.is_business_public(business_id))
         or public.is_business_member(business_id) or public.is_admin());
drop policy if exists reviews_moderate on public.reviews;
create policy reviews_moderate on public.reviews for update
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.guest_submit_review(p_token text, p_rating integer, p_comment text)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_appt     public.appointments;
  v_customer public.customers;
  v_name     text;
begin
  select * into v_appt from public.appointments where id = public._appointment_by_token(p_token);
  if not found then
    raise exception 'No se encontró la cita' using errcode = 'P0002';
  end if;
  if v_appt.status <> 'completed' then
    raise exception 'Podrás opinar cuando se complete la cita' using errcode = 'P0001';
  end if;
  if v_appt.starts_at < now() - interval '90 days' then
    raise exception 'Ya pasó el plazo para opinar sobre esta cita' using errcode = 'P0001';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Elige de 1 a 5 estrellas' using errcode = '22023';
  end if;
  if char_length(coalesce(p_comment, '')) > 1000 then
    raise exception 'El comentario es demasiado largo' using errcode = '22001';
  end if;
  select * into v_customer from public.customers where id = v_appt.customer_id;
  -- "Lucía M." — first name and initial only.
  v_name := split_part(btrim(v_customer.full_name), ' ', 1)
            || coalesce(' ' || nullif(left(split_part(btrim(v_customer.full_name), ' ', 2), 1), '') || '.', '');
  insert into public.reviews (business_id, appointment_id, author_name, service_name, rating, comment)
  values (v_appt.business_id, v_appt.id, left(v_name, 60), v_appt.service_name, p_rating, btrim(coalesce(p_comment, '')))
  on conflict (appointment_id) do nothing;
  if not found then
    raise exception 'Ya dejaste tu opinión sobre esta cita. ¡Gracias!' using errcode = 'P0001';
  end if;
  perform public.notify_business_members(v_appt.business_id, 'review.created',
    'Nueva opinión: ' || repeat('★', p_rating) || repeat('☆', 5 - p_rating),
    v_name || ' sobre ' || v_appt.service_name || coalesce(': “' || nullif(left(btrim(p_comment), 120), '') || '”', '.'),
    '/dashboard/reviews');
end;
$$;
grant execute on function public.guest_submit_review(text, integer, text) to anon, authenticated;

create or replace function public.business_rating(p_business_id uuid)
returns table (average numeric, total integer)
language sql stable security definer
set search_path = ''
as $$
  select round(avg(rating)::numeric, 1), count(*)::int
  from public.reviews where business_id = p_business_id and not is_hidden;
$$;
grant execute on function public.business_rating(uuid) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Guest self-service, now through appointment_links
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
    'review', (select jsonb_build_object('rating', r.rating, 'comment', r.comment) from public.reviews r where r.appointment_id = a.id),
    'business', jsonb_build_object(
      'id', b.id, 'name', b.name, 'slug', b.slug, 'timezone', b.timezone, 'logo_url', b.logo_url,
      'address_line', b.address_line, 'city', b.city, 'region', b.region, 'phone', b.phone,
      'whatsapp', b.whatsapp, 'brand_color', b.brand_color, 'email', b.email,
      'cancellation_window_hours', s.cancellation_window_hours,
      'reschedule_window_hours', s.reschedule_window_hours))
  from public.appointments a
  join public.customers c on c.id = a.customer_id
  join public.businesses b on b.id = a.business_id
  join public.business_settings s on s.business_id = a.business_id
  left join public.employees e on e.id = a.employee_id
  where a.id = public._appointment_by_token(p_token);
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
  select * into v_appt from public.appointments where id = public._appointment_by_token(p_token) for update;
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
  perform set_config('tempo.by_customer', 'on', true);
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
  v_id uuid := public._appointment_by_token(p_token);
begin
  if v_id is null then
    raise exception 'No se encontró la cita' using errcode = 'P0002';
  end if;
  perform set_config('tempo.by_customer', 'on', true);
  perform public._reschedule(v_id, p_starts_at, null, false);
end;
$$;
grant execute on function public.guest_reschedule_appointment(text, timestamptz) to anon, authenticated;

-- Guest bookings store their first link in appointment_links.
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
  appointment_id := v_id;
  manage_token := public.issue_appointment_link(v_id);
  return next;
end;
$$;
revoke execute on function public.book_appointment_guest(uuid, uuid, timestamptz, uuid, text, boolean, text, text, text) from public;
grant execute on function public.book_appointment_guest(uuid, uuid, timestamptz, uuid, text, boolean, text, text, text) to anon, authenticated;

-- In-app alert to the business when a guest changes or cancels.
create or replace function public.notify_guest_changes()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_customer public.customers;
  v_business public.businesses;
begin
  if current_setting('tempo.by_customer', true) is distinct from 'on' or (select auth.uid()) is not null then
    return new;
  end if;
  if new.status is not distinct from old.status and new.starts_at is not distinct from old.starts_at then
    return new;
  end if;
  select * into v_customer from public.customers where id = new.customer_id;
  if v_customer.user_id is not null then
    return new;
  end if;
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

-- -----------------------------------------------------------------------------
-- Email outbox
-- -----------------------------------------------------------------------------
create table if not exists public.email_events (
  id             bigserial primary key,
  appointment_id uuid references public.appointments (id) on delete cascade,
  kind           text not null,
  payload        jsonb not null default '{}',
  run_after      timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  claimed_at     timestamptz,
  sent_at        timestamptz,
  attempts       integer not null default 0,
  last_error     text
);
create index if not exists email_events_pending_idx on public.email_events (run_after) where sent_at is null;
alter table public.email_events enable row level security;
-- No policies: written by triggers, read by the server worker as the owner.

create or replace function public.appointment_email_events()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_staff boolean;
begin
  v_staff := v_actor is not null and exists (
    select 1 from public.business_members m where m.business_id = new.business_id and m.user_id = v_actor);

  if tg_op = 'INSERT' then
    insert into public.email_events (appointment_id, kind) values (new.id, 'customer_booked');
    if not v_staff then
      insert into public.email_events (appointment_id, kind) values (new.id, 'business_new');
    end if;
    return new;
  end if;

  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    insert into public.email_events (appointment_id, kind, payload)
    values (new.id, case when v_staff then 'customer_cancelled' else 'business_cancelled' end,
            jsonb_build_object('reason', new.cancellation_reason));
  elsif new.starts_at is distinct from old.starts_at then
    insert into public.email_events (appointment_id, kind, payload)
    values (new.id, case when v_staff then 'customer_rescheduled' else 'business_rescheduled' end,
            jsonb_build_object('previous_starts_at', old.starts_at));
  elsif old.status = 'pending' and new.status = 'confirmed' and v_staff then
    insert into public.email_events (appointment_id, kind) values (new.id, 'customer_confirmed');
  elsif new.status = 'completed' and old.status is distinct from 'completed' then
    -- Ask for a review a little after the visit.
    insert into public.email_events (appointment_id, kind, run_after)
    values (new.id, 'customer_review', greatest(now(), new.ends_at) + interval '2 hours');
  end if;
  return new;
end;
$$;
revoke execute on function public.appointment_email_events() from public, anon, authenticated;

drop trigger if exists appointments_email_events on public.appointments;
create trigger appointments_email_events after insert or update of status, starts_at on public.appointments
  for each row execute function public.appointment_email_events();

-- Reminders: called by the worker. Marks due appointments and queues emails.
create or replace function public.queue_due_reminders()
returns integer
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with due as (
    update public.appointments a
    set reminder_sent_at = now()
    from public.business_settings s
    where s.business_id = a.business_id
      and s.reminder_hours > 0
      and a.status in ('pending', 'confirmed')
      and a.reminder_sent_at is null
      and a.starts_at > now() + interval '15 minutes'
      and a.starts_at <= now() + make_interval(hours => s.reminder_hours)
      and a.created_at < now() - interval '3 hours'
    returning a.id, a.business_id, a.customer_id, a.service_name, a.starts_at
  ), queued as (
    insert into public.email_events (appointment_id, kind) select id, 'customer_reminder' from due
  ), app as (
    insert into public.notifications (user_id, business_id, type, title, body, link)
    select c.user_id, d.business_id, 'appointment.reminder',
           'Recordatorio: ' || d.service_name,
           b.name || ' — ' || public.fecha_es(d.starts_at, b.timezone) || '.',
           '/account/appointments'
    from due d
    join public.customers c on c.id = d.customer_id
    join public.businesses b on b.id = d.business_id
    where c.user_id is not null
  )
  select count(*) into v_count from due;
  return v_count;
end;
$$;
revoke execute on function public.queue_due_reminders() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Team invitations
-- -----------------------------------------------------------------------------
create table if not exists public.business_invitations (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  email       text not null check (email = lower(email) and char_length(email) <= 254),
  role        public.member_role not null check (role in ('manager', 'staff')),
  token_hash  text not null unique,
  invited_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz
);
create index if not exists business_invitations_business_idx on public.business_invitations (business_id);
alter table public.business_invitations enable row level security;
drop policy if exists business_invitations_read on public.business_invitations;
create policy business_invitations_read on public.business_invitations for select
  using (public.is_business_manager(business_id));
drop policy if exists business_invitations_delete on public.business_invitations;
create policy business_invitations_delete on public.business_invitations for delete
  using (public.is_business_manager(business_id));

create or replace function public.create_business_invitation(p_business_id uuid, p_email text, p_role public.member_role)
returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not public.is_business_manager(p_business_id) then
    raise exception 'Solo el dueño o un gerente puede invitar' using errcode = '42501';
  end if;
  if p_role not in ('manager', 'staff') then
    raise exception 'Rol no válido' using errcode = '22023';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'El correo no es válido' using errcode = '22023';
  end if;
  if exists (select 1 from public.business_members m join public.profiles p on p.id = m.user_id
             where m.business_id = p_business_id and p.email = v_email) then
    raise exception 'Esa persona ya tiene acceso a este negocio' using errcode = 'P0001';
  end if;
  if (select count(*) from public.business_invitations
      where business_id = p_business_id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Demasiadas invitaciones hoy. Inténtalo mañana.' using errcode = 'P0001';
  end if;
  delete from public.business_invitations where business_id = p_business_id and email = v_email and accepted_at is null;
  insert into public.business_invitations (business_id, email, role, token_hash, invited_by)
  values (p_business_id, v_email, p_role, public._token_hash(v_token), (select auth.uid()));
  return v_token;
end;
$$;
revoke execute on function public.create_business_invitation(uuid, text, public.member_role) from public, anon;
grant execute on function public.create_business_invitation(uuid, text, public.member_role) to authenticated;

create or replace function public.invitation_info(p_token text)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object('email', i.email, 'role', i.role, 'business_name', b.name, 'business_logo', b.logo_url,
                            'expired', i.expires_at < now(), 'accepted', i.accepted_at is not null)
  from public.business_invitations i join public.businesses b on b.id = i.business_id
  where i.token_hash = public._token_hash(coalesce(p_token, ''));
$$;
grant execute on function public.invitation_info(text) to anon, authenticated;

create or replace function public.accept_business_invitation(p_token text)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_inv     public.business_invitations;
  v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id = (select auth.uid());
  if not found or not v_profile.is_active then
    raise exception 'Inicia sesión para aceptar la invitación' using errcode = '28000';
  end if;
  select * into v_inv from public.business_invitations
  where token_hash = public._token_hash(coalesce(p_token, '')) for update;
  if not found or v_inv.accepted_at is not null or v_inv.expires_at < now() then
    raise exception 'La invitación no es válida o caducó. Pide una nueva.' using errcode = 'P0002';
  end if;
  if v_inv.email <> v_profile.email then
    raise exception 'Esta invitación es para %. Inicia sesión con ese correo.', v_inv.email using errcode = '42501';
  end if;
  insert into public.business_members (business_id, user_id, role)
  values (v_inv.business_id, v_profile.id, v_inv.role)
  on conflict do nothing;
  update public.business_invitations set accepted_at = now() where id = v_inv.id;
  if v_profile.role = 'customer' then
    update public.profiles set role = 'business_owner' where id = v_profile.id;
  end if;
  perform public.notify_business_members(v_inv.business_id, 'team.joined',
    coalesce(nullif(v_profile.full_name, ''), v_profile.email) || ' se unió al equipo', 'Ya tiene acceso al panel del negocio.', '/dashboard/employees');
  return v_inv.business_id;
end;
$$;
revoke execute on function public.accept_business_invitation(text) from public, anon;
grant execute on function public.accept_business_invitation(text) to authenticated;

create or replace function public.remove_business_member(p_business_id uuid, p_user_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_business_manager(p_business_id) then
    raise exception 'Solo el dueño o un gerente puede quitar accesos' using errcode = '42501';
  end if;
  if exists (select 1 from public.business_members where business_id = p_business_id and user_id = p_user_id and role = 'owner') then
    raise exception 'No se puede quitar al dueño del negocio' using errcode = 'P0001';
  end if;
  delete from public.business_members where business_id = p_business_id and user_id = p_user_id;
end;
$$;
revoke execute on function public.remove_business_member(uuid, uuid) from public, anon;
grant execute on function public.remove_business_member(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Calendar feeds (subscribe from Google / Apple / Outlook calendar)
-- -----------------------------------------------------------------------------
create table if not exists public.calendar_feeds (
  token_hash  text primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (business_id, user_id)
);
alter table public.calendar_feeds enable row level security;

create or replace function public.reset_calendar_feed(p_business_id uuid)
returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not public.is_business_member(p_business_id) then
    raise exception 'No tienes acceso a este negocio' using errcode = '42501';
  end if;
  insert into public.calendar_feeds (token_hash, business_id, user_id)
  values (public._token_hash(v_token), p_business_id, (select auth.uid()))
  on conflict (business_id, user_id) do update set token_hash = excluded.token_hash, created_at = now();
  return v_token;
end;
$$;
revoke execute on function public.reset_calendar_feed(uuid) from public, anon;
grant execute on function public.reset_calendar_feed(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Login throttling
-- -----------------------------------------------------------------------------
create table if not exists auth.login_attempts (
  id         bigserial primary key,
  email      text not null,
  ip         text,
  success    boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_email_idx on auth.login_attempts (email, created_at desc);
create index if not exists login_attempts_ip_idx on auth.login_attempts (ip, created_at desc);

-- -----------------------------------------------------------------------------
-- Account deletion (by the person themselves)
-- -----------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Inicia sesión' using errcode = '28000';
  end if;
  if exists (select 1 from public.businesses where owner_id = v_uid) then
    raise exception 'Eres dueño de un negocio. Escríbenos para cerrarlo antes de eliminar tu cuenta.' using errcode = 'P0001', hint = 'owns_business';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and role = 'admin') then
    raise exception 'Un administrador no puede eliminar su propia cuenta' using errcode = 'P0001';
  end if;
  -- Upcoming bookings are cancelled so the businesses free the time.
  perform set_config('tempo.status_note', 'El cliente eliminó su cuenta', true);
  update public.appointments a set status = 'cancelled', cancellation_reason = 'El cliente eliminó su cuenta'
  from public.customers c
  where c.id = a.customer_id and c.user_id = v_uid and a.status in ('pending', 'confirmed') and a.starts_at > now();
  delete from auth.users where id = v_uid;
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
