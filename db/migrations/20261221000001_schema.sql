-- =============================================================================
-- Tempo — multi-tenant appointment platform
-- Migration 1: core schema (types, tables, constraints, indexes, timestamps)
-- =============================================================================

create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- -----------------------------------------------------------------------------
-- Enumerated types
-- -----------------------------------------------------------------------------
create type public.platform_role as enum ('customer', 'business_owner', 'admin');
create type public.business_status as enum ('pending', 'active', 'suspended', 'deactivated');
create type public.member_role as enum ('owner', 'manager', 'staff');
create type public.appointment_status as enum ('pending', 'confirmed', 'completed', 'cancelled', 'no_show');
create type public.exception_kind as enum ('holiday', 'time_off', 'blocked');

-- -----------------------------------------------------------------------------
-- Generic updated_at trigger
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Profiles ("users"): one row per auth.users row, holds app-level identity.
-- -----------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text not null,
  full_name     text not null default '' check (char_length(full_name) <= 120),
  phone         text check (phone is null or char_length(phone) <= 40),
  avatar_url    text,
  role          public.platform_role not null default 'customer',
  timezone      text not null default 'UTC',
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);
create index profiles_email_idx on public.profiles (lower(email));
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Platform-wide settings (single row, id = true)
-- -----------------------------------------------------------------------------
create table public.platform_settings (
  id                          boolean primary key default true check (id),
  platform_name               text not null default 'Tempo',
  support_email               text not null default 'support@tempo.app',
  allow_business_signup       boolean not null default true,
  require_business_approval   boolean not null default true,
  default_timezone            text not null default 'America/New_York',
  default_currency            text not null default 'USD' check (char_length(default_currency) = 3),
  updated_at                  timestamptz not null default now()
);
insert into public.platform_settings (id) values (true);
create trigger platform_settings_updated_at before update on public.platform_settings
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Categories
-- -----------------------------------------------------------------------------
create table public.business_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null check (char_length(name) between 2 and 60),
  description text not null default '',
  icon        text not null default 'calendar',
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger business_categories_updated_at before update on public.business_categories
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Businesses (tenants)
-- -----------------------------------------------------------------------------
create table public.businesses (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references public.profiles (id) on delete restrict,
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  name          text not null check (char_length(name) between 2 and 100),
  tagline       text not null default '' check (char_length(tagline) <= 140),
  description   text not null default '' check (char_length(description) <= 4000),
  category_id   uuid references public.business_categories (id) on delete set null,
  logo_url      text,
  cover_url     text,
  email         text,
  phone         text,
  website       text,
  address_line  text not null default '',
  city          text not null default '',
  region        text not null default '',
  postal_code   text not null default '',
  country       text not null default '',
  timezone      text not null default 'America/New_York',
  currency      text not null default 'USD' check (char_length(currency) = 3),
  status        public.business_status not null default 'pending',
  status_reason text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index businesses_owner_idx on public.businesses (owner_id);
create index businesses_category_idx on public.businesses (category_id);
create index businesses_status_idx on public.businesses (status);
create index businesses_search_idx on public.businesses
  using gin ((name || ' ' || tagline || ' ' || city) extensions.gin_trgm_ops);
create trigger businesses_updated_at before update on public.businesses
  for each row execute function public.set_updated_at();

-- Membership of users in businesses (tenant access control).
create table public.business_members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.member_role not null default 'manager',
  created_at  timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index business_members_user_idx on public.business_members (user_id);

-- Per-business booking policies.
create table public.business_settings (
  business_id                uuid primary key references public.businesses (id) on delete cascade,
  slot_interval_minutes      integer not null default 15 check (slot_interval_minutes in (5, 10, 15, 20, 30, 60)),
  min_notice_minutes         integer not null default 60 check (min_notice_minutes between 0 and 10080),
  max_advance_days           integer not null default 60 check (max_advance_days between 1 and 365),
  cancellation_window_hours  integer not null default 24 check (cancellation_window_hours between 0 and 720),
  reschedule_window_hours    integer not null default 24 check (reschedule_window_hours between 0 and 720),
  auto_confirm               boolean not null default true,
  allow_any_professional     boolean not null default true,
  booking_policy_text        text not null default '' check (char_length(booking_policy_text) <= 2000),
  updated_at                 timestamptz not null default now()
);
create trigger business_settings_updated_at before update on public.business_settings
  for each row execute function public.set_updated_at();

-- Weekly opening hours (one row per open weekday; 0 = Sunday … 6 = Saturday).
create table public.business_hours (
  business_id uuid not null references public.businesses (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  opens_at    time not null,
  closes_at   time not null,
  primary key (business_id, weekday),
  check (opens_at < closes_at)
);

-- -----------------------------------------------------------------------------
-- Services
-- -----------------------------------------------------------------------------
create table public.services (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  name             text not null check (char_length(name) between 2 and 100),
  description      text not null default '' check (char_length(description) <= 2000),
  category         text not null default '' check (char_length(category) <= 60),
  price_cents      integer not null default 0 check (price_cents >= 0),
  duration_minutes integer not null check (duration_minutes between 5 and 720),
  buffer_minutes   integer not null default 0 check (buffer_minutes between 0 and 240),
  is_active        boolean not null default true,
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, business_id)
);
create index services_business_idx on public.services (business_id, is_active);
create trigger services_updated_at before update on public.services
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Employees / professionals
-- -----------------------------------------------------------------------------
create table public.employees (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 2 and 100),
  title       text not null default '' check (char_length(title) <= 100),
  bio         text not null default '' check (char_length(bio) <= 1000),
  avatar_url  text,
  color       text not null default '#0071E3' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, business_id)
);
create index employees_business_idx on public.employees (business_id, is_active);
create trigger employees_updated_at before update on public.employees
  for each row execute function public.set_updated_at();

-- Which services each employee is qualified to provide (same-tenant enforced).
create table public.employee_services (
  business_id uuid not null,
  employee_id uuid not null,
  service_id  uuid not null,
  primary key (employee_id, service_id),
  foreign key (employee_id, business_id) references public.employees (id, business_id) on delete cascade,
  foreign key (service_id, business_id) references public.services (id, business_id) on delete cascade
);
create index employee_services_service_idx on public.employee_services (service_id);
create index employee_services_business_idx on public.employee_services (business_id);

-- Weekly working schedule (one shift per weekday, optional break).
create table public.employee_schedules (
  business_id uuid not null,
  employee_id uuid not null,
  weekday     smallint not null check (weekday between 0 and 6),
  start_time  time not null,
  end_time    time not null,
  break_start time,
  break_end   time,
  primary key (employee_id, weekday),
  foreign key (employee_id, business_id) references public.employees (id, business_id) on delete cascade,
  check (start_time < end_time),
  check ((break_start is null) = (break_end is null)),
  check (break_start is null or (break_start < break_end and break_start >= start_time and break_end <= end_time))
);
create index employee_schedules_business_idx on public.employee_schedules (business_id);

-- Holidays (business-wide, employee_id null), time off and ad-hoc blocked periods.
create table public.schedule_exceptions (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  employee_id uuid,
  kind        public.exception_kind not null default 'time_off',
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  reason      text not null default '' check (char_length(reason) <= 200),
  created_at  timestamptz not null default now(),
  foreign key (employee_id, business_id) references public.employees (id, business_id) on delete cascade,
  check (starts_at < ends_at)
);
create index schedule_exceptions_lookup_idx on public.schedule_exceptions
  using gist (business_id, tstzrange(starts_at, ends_at));

-- -----------------------------------------------------------------------------
-- Customers (tenant-scoped customer records; may link to a platform user)
-- -----------------------------------------------------------------------------
create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid references public.profiles (id) on delete set null,
  full_name   text not null check (char_length(full_name) between 1 and 120),
  email       text,
  phone       text,
  notes       text not null default '' check (char_length(notes) <= 4000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (business_id, user_id),
  unique (id, business_id)
);
create index customers_business_idx on public.customers (business_id, full_name);
create index customers_user_idx on public.customers (user_id);
create trigger customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Appointments
-- -----------------------------------------------------------------------------
create table public.appointments (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references public.businesses (id) on delete cascade,
  service_id          uuid not null,
  employee_id         uuid not null,
  customer_id         uuid not null,
  starts_at           timestamptz not null,
  ends_at             timestamptz not null,
  -- ends_at + service buffer: the employee is unavailable until this moment.
  blocked_until       timestamptz not null,
  status              public.appointment_status not null default 'pending',
  service_name        text not null,
  price_cents         integer not null check (price_cents >= 0),
  currency            text not null default 'USD',
  customer_notes      text not null default '' check (char_length(customer_notes) <= 1000),
  cancellation_reason text,
  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  foreign key (service_id, business_id) references public.services (id, business_id) on delete restrict,
  foreign key (employee_id, business_id) references public.employees (id, business_id) on delete restrict,
  foreign key (customer_id, business_id) references public.customers (id, business_id) on delete cascade,
  check (starts_at < ends_at),
  check (ends_at <= blocked_until),
  -- Database-level double-booking protection: an employee can never hold two
  -- active (pending/confirmed) appointments whose blocked ranges overlap.
  constraint appointments_no_overlap exclude using gist (
    employee_id with =,
    tstzrange(starts_at, blocked_until, '[)') with &&
  ) where (status in ('pending', 'confirmed'))
);
create index appointments_business_start_idx on public.appointments (business_id, starts_at);
create index appointments_employee_start_idx on public.appointments (employee_id, starts_at);
create index appointments_customer_idx on public.appointments (customer_id, starts_at desc);
create index appointments_status_idx on public.appointments (business_id, status);
create trigger appointments_updated_at before update on public.appointments
  for each row execute function public.set_updated_at();

create table public.appointment_status_history (
  id             bigint generated always as identity primary key,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  business_id    uuid not null references public.businesses (id) on delete cascade,
  from_status    public.appointment_status,
  to_status      public.appointment_status not null,
  changed_by     uuid references public.profiles (id) on delete set null,
  note           text,
  created_at     timestamptz not null default now()
);
create index appointment_status_history_appt_idx on public.appointment_status_history (appointment_id, created_at);
create index appointment_status_history_business_idx on public.appointment_status_history (business_id, created_at desc);

-- -----------------------------------------------------------------------------
-- In-app notifications
-- -----------------------------------------------------------------------------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text not null default '',
  link        text,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
