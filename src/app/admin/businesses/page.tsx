import type { Metadata } from "next";
import { Suspense } from "react";
import { Building2 } from "lucide-react";
import { BusinessesTable, type AdminBusiness } from "@/components/admin/businesses-table";
import { SearchFilter } from "@/components/dashboard/url-filters";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import { requireAdmin } from "@/lib/auth";
import type { BusinessStatus } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Businesses · Admin" };

const STATUSES = ["all", "pending", "active", "suspended", "deactivated"] as const;

export default function AdminBusinessesPage(props: PageProps<"/admin/businesses">) {
  return (
    <div className="animate-fade-in">
      <PageHeader title="Businesses" description="Approve new listings and manage existing ones." />
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Businesses {...props} />
      </Suspense>
    </div>
  );
}

async function Businesses({ searchParams }: PageProps<"/admin/businesses">) {
  const sp = await searchParams;
  await requireAdmin();
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const status = (STATUSES as readonly string[]).includes(one("status") ?? "") ? (one("status") as (typeof STATUSES)[number]) : "all";
  const q = one("q")?.trim().slice(0, 80).replace(/[%,()]/g, " ");
  const supabase = await createClient();
  let query = supabase
    .from("businesses")
    .select(
      "id, name, slug, logo_url, city, country, email, phone, status, status_reason, created_at, timezone, category:business_categories(name), owner:profiles!businesses_owner_id_fkey(id, full_name, email), services(count), employees(count), upcoming:appointments(count)",
    )
    .order("created_at", { ascending: false })
    .in("upcoming.status", ["pending", "confirmed"])
    .gte("upcoming.starts_at", new Date().toISOString());
  if (status !== "all") query = query.eq("status", status as BusinessStatus);
  if (q) query = query.or(`name.ilike.%${q}%,slug.ilike.%${q}%,city.ilike.%${q}%`);
  const [{ data, error }, { data: counts }] = await Promise.all([query, supabase.from("businesses").select("status")]);
  if (error) throw new Error(error.message);
  const rows: AdminBusiness[] = (data ?? []).map((b) => ({
    ...b,
    category: b.category as AdminBusiness["category"],
    owner: b.owner as AdminBusiness["owner"],
    services: (b.services as unknown as { count: number }[])[0]?.count ?? 0,
    employees: (b.employees as unknown as { count: number }[])[0]?.count ?? 0,
    upcoming: (b.upcoming as unknown as { count: number }[])[0]?.count ?? 0,
  }));
  const countOf = (s: string) => (counts ?? []).filter((c) => s === "all" || c.status === s).length;
  const href = (s: string) => `/admin/businesses?status=${s}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const focusId = one("id") ?? null;

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Segmented
          ariaLabel="Status"
          value={status}
          className="self-start overflow-x-auto"
          options={STATUSES.map((s) => ({ value: s, label: `${s === "all" ? "All" : s[0].toUpperCase() + s.slice(1)} ${countOf(s)}`, href: href(s) }))}
        />
        <SearchFilter placeholder="Search name, address or city" className="flex-1" />
      </div>
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
          <EmptyState icon={Building2} title="No businesses found" description={q ? "Try a different search." : "Nothing in this state right now."} />
        </div>
      ) : (
        <BusinessesTable key={focusId ?? "list"} rows={rows} focusId={focusId} />
      )}
    </>
  );
}
