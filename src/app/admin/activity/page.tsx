import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityFeed } from "@/components/admin/activity-feed";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import { requireAdmin } from "@/lib/auth";
import { getAuditLog } from "@/lib/queries/admin";

export const metadata: Metadata = { title: "Actividad · Admin" };

const TYPES = [
  { value: "all", label: "Todo" },
  { value: "business", label: "Negocios" },
  { value: "user", label: "Usuarios" },
  { value: "category", label: "Categorías" },
  { value: "platform", label: "Configuración" },
];

export default function AdminActivityPage(props: PageProps<"/admin/activity">) {
  return (
    <div className="animate-fade-in">
      <PageHeader title="Actividad" description="Registro de altas, aprobaciones, cambios de rol y de configuración." />
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Activity {...props} />
      </Suspense>
    </div>
  );
}

async function Activity({ searchParams }: PageProps<"/admin/activity">) {
  const sp = await searchParams;
  await requireAdmin();
  const type = typeof sp.type === "string" && TYPES.some((t) => t.value === sp.type) ? sp.type : "all";
  const before = typeof sp.before === "string" && !Number.isNaN(Date.parse(sp.before)) ? sp.before : undefined;
  const PAGE = 40;
  const entries = await getAuditLog({ limit: PAGE, before, type: type === "all" ? undefined : type });
  return (
    <>
      <Segmented ariaLabel="Filtro" className="mb-5" value={type} options={TYPES.map((t) => ({ ...t, href: `/admin/activity?type=${t.value}` }))} />
      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
        <ActivityFeed entries={entries} empty="No hay actividad registrada con este filtro." />
      </div>
      <div className="mt-4 flex justify-between">
        {before ? <Link href={`/admin/activity?type=${type}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>Más reciente</Link> : <span />}
        {entries.length === PAGE && (
          <Link href={`/admin/activity?type=${type}&before=${encodeURIComponent(entries[entries.length - 1].created_at)}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Anterior
          </Link>
        )}
      </div>
    </>
  );
}
