-- =============================================================================
-- Platform audit log (activity monitoring for administrators)
-- =============================================================================
create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  target_type text not null,
  target_id   uuid,
  summary     text not null default '',
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);
create index audit_log_target_idx on public.audit_log (target_type, target_id, created_at desc);

alter table public.audit_log enable row level security;
create policy "audit_log: admins read" on public.audit_log
  for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.audit_log from authenticated, anon;

-- Businesses: creation and status changes (approve / suspend / deactivate).
-- Spanish labels for enum values used in audit summaries.
create or replace function public.estado_negocio_es(p public.business_status)
returns text language sql immutable set search_path = '' as $$
  select case p when 'active' then 'activo' when 'pending' then 'en revisión'
                when 'suspended' then 'suspendido' else 'desactivado' end;
$$;

create or replace function public.rol_es(p public.platform_role)
returns text language sql immutable set search_path = '' as $$
  select case p when 'admin' then 'administrador' when 'business_owner' then 'dueño de negocio' else 'cliente' end;
$$;

create or replace function public.audit_business_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_title text;
  v_body  text;
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (actor_id, action, target_type, target_id, summary, details, created_at)
    values ((select auth.uid()), 'business.created', 'business', new.id, format('Se creó %s', new.name),
            jsonb_build_object('status', new.status), new.created_at);
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.audit_log (actor_id, action, target_type, target_id, summary, details)
    values ((select auth.uid()), 'business.status_changed', 'business', new.id,
            format('%s: %s → %s', new.name, public.estado_negocio_es(old.status), public.estado_negocio_es(new.status)),
            jsonb_build_object('from', old.status, 'to', new.status, 'reason', new.status_reason));

    v_title := case new.status
      when 'active'      then case when old.status = 'pending' then 'Tu negocio fue aprobado' else 'Tu negocio está activo de nuevo' end
      when 'suspended'   then 'Tu negocio fue suspendido'
      when 'deactivated' then 'Tu negocio fue desactivado'
      else 'Tu negocio está en revisión' end;
    v_body := case new.status
      when 'active' then format('%s ya está publicado y acepta reservas.', new.name)
      else coalesce(nullif(new.status_reason, ''), format('%s no está visible para los clientes.', new.name)) end;
    perform public.notify_business_members(new.id, 'business_status', v_title, v_body, '/dashboard');
  end if;
  return new;
end;
$$;

create trigger businesses_audit after insert or update of status on public.businesses
  for each row execute function public.audit_business_change();

-- Users: sign-ups, role changes and (de)activation.
create or replace function public.audit_profile_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (actor_id, action, target_type, target_id, summary, details, created_at)
    values (new.id, 'user.signed_up', 'user', new.id, format('%s se registró', coalesce(nullif(new.full_name, ''), new.email)),
            jsonb_build_object('role', new.role), new.created_at);
    return new;
  end if;
  if new.role is distinct from old.role then
    insert into public.audit_log (actor_id, action, target_type, target_id, summary, details)
    values ((select auth.uid()), 'user.role_changed', 'user', new.id,
            format('%s: %s → %s', coalesce(nullif(new.full_name, ''), new.email), public.rol_es(old.role), public.rol_es(new.role)),
            jsonb_build_object('from', old.role, 'to', new.role));
  end if;
  if new.is_active is distinct from old.is_active then
    insert into public.audit_log (actor_id, action, target_type, target_id, summary)
    values ((select auth.uid()), case when new.is_active then 'user.reactivated' else 'user.deactivated' end, 'user', new.id,
            format('%s fue %s', coalesce(nullif(new.full_name, ''), new.email), case when new.is_active then 'reactivado' else 'desactivado' end));
  end if;
  return new;
end;
$$;

create trigger profiles_audit after insert or update of role, is_active on public.profiles
  for each row execute function public.audit_profile_change();

-- Categories and platform settings.
create or replace function public.audit_category_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_row public.business_categories := case when tg_op = 'DELETE' then old else new end;
begin
  insert into public.audit_log (actor_id, action, target_type, target_id, summary)
  values ((select auth.uid()), 'category.' || lower(tg_op), 'category', v_row.id,
          format('Categoría “%s” %s', v_row.name, case tg_op when 'INSERT' then 'creada' when 'UPDATE' then 'actualizada' else 'eliminada' end));
  return v_row;
end;
$$;

create or replace function public.audit_settings_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (actor_id, action, target_type, summary, details)
  values ((select auth.uid()), 'settings.updated', 'platform', 'Configuración de la plataforma actualizada',
          jsonb_build_object('allow_business_signup', new.allow_business_signup,
                             'require_business_approval', new.require_business_approval));
  return new;
end;
$$;

create trigger business_categories_audit after insert or update or delete on public.business_categories
  for each row execute function public.audit_category_change();
create trigger platform_settings_audit after update on public.platform_settings
  for each row execute function public.audit_settings_change();

revoke execute on function public.audit_business_change() from public, anon, authenticated;
revoke execute on function public.audit_profile_change() from public, anon, authenticated;
revoke execute on function public.audit_category_change() from public, anon, authenticated;
revoke execute on function public.audit_settings_change() from public, anon, authenticated;
