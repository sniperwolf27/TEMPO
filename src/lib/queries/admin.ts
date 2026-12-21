import "server-only";
import { createClient } from "@/lib/supabase/server";

export type PlatformAnalytics = {
  businesses: { total: number; active: number; pending: number; suspended: number; deactivated: number; new: number };
  users: { total: number; customers: number; business_owners: number; admins: number; inactive: number; new: number };
  appointments: { total: number; pending: number; confirmed: number; completed: number; cancelled: number; no_show: number; gmv_cents: number };
  daily: { day: string; appointments: number; signups: number; gmv_cents: number }[];
  categories: { id: string; name: string; businesses: number; appointments: number }[];
  top_businesses: { id: string; name: string; slug: string; currency: string; appointments: number; revenue_cents: number }[];
};

export async function getPlatformAnalytics(from: Date, to: Date) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_analytics", { p_from: from.toISOString(), p_to: to.toISOString() });
  if (error) throw new Error(error.message);
  return data as unknown as PlatformAnalytics;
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
  const supabase = await createClient();
  let q = supabase
    .from("audit_log")
    .select("id, action, target_type, target_id, summary, details, created_at, actor:profiles(full_name, email)")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (before) q = q.lt("created_at", before);
  if (type) q = q.eq("target_type", type);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as AuditEntry[];
}
