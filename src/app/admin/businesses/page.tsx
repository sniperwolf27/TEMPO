import type { Metadata } from "next";
import { Suspense } from "react";
import { Building2 } from "lucide-react";
import { BusinessesTable, type AdminBusiness } from "@/components/admin/businesses-table";
import { SearchFilter } from "@/components/dashboard/url-filters";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import { db, requireAdmin } from "@/lib/auth";
import { BUSINESS_STATUS, type BusinessStatus } from "@/lib/constants";

export const metadata: Metadata = { title: "Negocios · Admin" };

const STATUSES = ["all", "pending", "active", "suspended", "deactivated"] as const;

export default function AdminBusinessesPage(props: PageProps<"/admin/businesses">) {
  return (
    <div className="animate-fade-in">
      <PageHeader title="Negocios" description="Aprueba negocios nuevos y gestiona los existentes." />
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
  const q = one("q")?.trim().slice(0, 80);
  const pattern = q ? `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
  const { rows, counts } = await db(async (tx) => ({
    rows: await tx<AdminBusiness[]>`
      select b.id, b.name, b.slug, b.logo_url, b.city, b.country, b.email, b.phone, b.status, b.status_reason, b.created_at, b.timezone,
             (select json_build_object('name', c.name) from public.business_categories c where c.id = b.category_id) as category,
             (select json_build_object('id', p.id, 'full_name', p.full_name, 'email', p.email) from public.profiles p where p.id = b.owner_id) as owner,
             (select count(*) from public.services s where s.business_id = b.id) as services,
             (select count(*) from public.employees e where e.business_id = b.id) as employees,
             (select count(*) from public.appointments a
               where a.business_id = b.id and a.status in ('pending', 'confirmed') and a.starts_at >= now()) as upcoming
      from public.businesses b
      where (${status} = 'all' or b.status::text = ${status})
        and (${pattern}::text is null or b.name ilike ${pattern} or b.slug ilike ${pattern} or b.city ilike ${pattern})
      order by b.created_at desc`,
    counts: await tx<{ status: BusinessStatus }[]>`select status from public.businesses`,
  }));
  const countOf = (s: string) => counts.filter((c) => s === "all" || c.status === s).length;
  const href = (s: string) => `/admin/businesses?status=${s}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const focusId = one("id") ?? null;

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Segmented
          ariaLabel="Estado"
          value={status}
          className="self-start overflow-x-auto"
          options={STATUSES.map((s) => ({ value: s, label: `${s === "all" ? "Todos" : BUSINESS_STATUS[s].label} ${countOf(s)}`, href: href(s) }))}
        />
        <SearchFilter placeholder="Busca por nombre, dirección o ciudad" className="flex-1" />
      </div>
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
          <EmptyState icon={Building2} title="No se encontraron negocios" description={q ? "Prueba con otra búsqueda." : "No hay nada en este estado ahora mismo."} />
        </div>
      ) : (
        <BusinessesTable key={focusId ?? "list"} rows={[...rows]} focusId={focusId} />
      )}
    </>
  );
}
