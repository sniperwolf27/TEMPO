-- =============================================================================
-- Migration 9: the plan shown on the home page (edited in Admin → Configuración).
-- Payment is collected outside the app (e.g. cash), so these are display texts.
-- =============================================================================

alter table public.platform_settings add column if not exists plan_price text not null default ''
  check (char_length(plan_price) <= 40);
alter table public.platform_settings add column if not exists plan_period text not null default 'al mes'
  check (char_length(plan_period) <= 40);
alter table public.platform_settings add column if not exists plan_note text not null default ''
  check (char_length(plan_note) <= 200);
alter table public.platform_settings add column if not exists sales_whatsapp text not null default ''
  check (char_length(sales_whatsapp) <= 40);
