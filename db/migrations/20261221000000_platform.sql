-- =============================================================================
-- Migration 0: platform bootstrap for a plain PostgreSQL database (Railway).
--
-- The app connects as the database owner and, inside each request's
-- transaction, switches to the `anon` or `authenticated` role and sets
-- `request.jwt.claim.sub` to the signed-in user's id. Row Level Security
-- policies and SECURITY DEFINER functions then read the caller through
-- `auth.uid()`, exactly as they would behind an API gateway.
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Request roles. NOLOGIN: nobody connects as them directly.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
end $$;

-- The connecting (owner) role must be able to switch into the request roles.
do $$
begin
  execute format('grant anon, authenticated to %I', current_user);
end $$;

grant usage on schema public, extensions to anon, authenticated;

-- Tables and functions created by later migrations are reachable by the
-- request roles; RLS policies and explicit revokes narrow that down.
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
alter default privileges in schema public grant usage, select on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Identity: accounts and credentials. Only the server touches this schema.
-- -----------------------------------------------------------------------------
create schema if not exists auth;
grant usage on schema auth to anon, authenticated;

create table if not exists auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text not null unique check (email = lower(email)),
  encrypted_password text not null,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  last_sign_in_at    timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
revoke all on auth.users from anon, authenticated;

-- One-time password reset tokens (only a SHA-256 hash is stored).
create table if not exists auth.password_resets (
  token_hash text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_resets_user_idx on auth.password_resets (user_id);
revoke all on auth.password_resets from anon, authenticated;

-- The current caller, as set by the app for the current transaction.
create or replace function auth.uid()
returns uuid
language sql stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
grant execute on function auth.uid() to anon, authenticated;
