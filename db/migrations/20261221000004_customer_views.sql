-- =============================================================================
-- Migration 4: customer-facing read helpers
-- Customers must see their own appointments across businesses without being
-- able to read the business-private `customers` table (internal notes).
-- =============================================================================

create or replace function public.my_appointments()
returns setof public.appointments
language sql stable security definer
set search_path = ''
as $$
  select a.*
  from public.appointments a
  join public.customers c on c.id = a.customer_id
  where c.user_id = (select auth.uid());
$$;

revoke execute on function public.my_appointments() from public, anon;
grant execute on function public.my_appointments() to authenticated;

-- Business-facing customer directory with visit statistics.
create or replace function public.business_customers(p_business_id uuid)
returns table (
  id uuid,
  full_name text,
  email text,
  phone text,
  notes text,
  user_id uuid,
  created_at timestamptz,
  appointments bigint,
  completed bigint,
  no_shows bigint,
  last_visit timestamptz,
  next_visit timestamptz,
  lifetime_cents bigint
)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not (public.is_business_member(p_business_id) or public.is_admin()) then
    raise exception 'No tienes autorización para este negocio' using errcode = '42501';
  end if;
  return query
  select c.id, c.full_name, c.email, c.phone, c.notes, c.user_id, c.created_at,
         count(a.id) filter (where a.status <> 'cancelled'),
         count(a.id) filter (where a.status = 'completed'),
         count(a.id) filter (where a.status = 'no_show'),
         max(a.starts_at) filter (where a.status = 'completed'),
         min(a.starts_at) filter (where a.status in ('pending', 'confirmed') and a.starts_at > now()),
         coalesce(sum(a.price_cents) filter (where a.status = 'completed'), 0)::bigint
  from public.customers c
  left join public.appointments a on a.customer_id = c.id
  where c.business_id = p_business_id
  group by c.id;
end;
$$;

revoke execute on function public.business_customers(uuid) from public, anon;
grant execute on function public.business_customers(uuid) to authenticated;
