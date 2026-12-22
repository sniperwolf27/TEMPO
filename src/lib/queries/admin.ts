import "server-only";
import { db } from "@/lib/auth";

export type PlatformAnalytics = {
  businesses: { total: number; active: number; pending: number; suspended: number; deactivated: number; new: number };
  users: { total: number; customers: number; business_owners: number; admins: number; inactive: number; new: number };
  /** gmv_cents is in `currency` only; see gmv_by_currency for every currency. */
  appointments: { total: number; pending: number; confirmed: number; completed: number; cancelled: number; no_show: number; currency: string; gmv_cents: number };
  gmv_by_currency: { currency: string; cents: number; completed: number }[];
  daily: { day: string; appointments: number; signups: number; gmv_cents: number }[];
  categories: { id: string; name: string; businesses: number; appointments: number }[];
  top_businesses: { id: string; name: string; slug: string; currency: string; appointments: number; revenue_cents: number }[];
};

export async function getPlatformAnalytics(from: Date, to: Date, currency?: string) {
  const [row] = await db((tx) => tx<{ data: PlatformAnalytics }[]>`
    select public.platform_analytics(${from.toISOString()}, ${to.toISOString()}, ${currency ?? null}) as data`);
  return row.data;
}

export type AuditEntry = {
  id: number;
  action: string;
  target_type: string;
  target_id: string | null;
  summary: string;
  details: Record<string, unknown>;
  created_at: string;
  actor: { full_name: string; email: string } | null;
};

export async function getAuditLog({ limit = 50, before, type }: { limit?: number; before?: string; type?: string } = {}) {
  const rows = await db((tx) => tx<AuditEntry[]>`
    select l.id, l.action, l.target_type, l.target_id, l.summary, l.details, l.created_at,
           (select json_build_object('full_name', p.full_name, 'email', p.email) from public.profiles p where p.id = l.actor_id) as actor
    from public.audit_log l
    where (${before ?? null}::timestamptz is null or l.created_at < ${before ?? null}::timestamptz)
      and (${type ?? null}::text is null or l.target_type = ${type ?? null})
    order by l.created_at desc, l.id desc
    limit ${limit}`);
  return [...rows];
}
