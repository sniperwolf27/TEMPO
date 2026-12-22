import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { subDays } from "date-fns";
import { Building2, CalendarCheck2, CircleDollarSign, Hourglass, Users } from "lucide-react";
import { ActivityFeed } from "@/components/admin/activity-feed";
import { ApproveButton } from "@/components/admin/business-status-dialog";
import { BusinessLogo } from "@/components/business/business-cover";
import { ColumnChartCard } from "@/components/charts/chart-card";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { db, requireAdmin } from "@/lib/auth";
import { bucketSeries } from "@/lib/analytics";
import { pluralize } from "@/lib/utils";
import { formatMoney, formatNumber, timeAgo } from "@/lib/format";
import { getAuditLog, getPlatformAnalytics } from "@/lib/queries/admin";

export const metadata: Metadata = { title: "Administración" };

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="dashboard" />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const profile = await requireAdmin();
  const now = new Date();
  const from = subDays(now, 30);
  const [stats, pending, activity] = await Promise.all([
    getPlatformAnalytics(from, now),
    db((tx) => tx<
      { id: string; name: string; slug: string; logo_url: string | null; city: string; created_at: string;
        category: { name: string } | null; owner: { full_name: string; email: string } | null }[]
    >`
      select b.id, b.name, b.slug, b.logo_url, b.city, b.created_at,
             (select json_build_object('name', c.name) from public.business_categories c where c.id = b.category_id) as category,
             (select json_build_object('full_name', p.full_name, 'email', p.email) from public.profiles p where p.id = b.owner_id) as owner
      from public.businesses b
      where b.status = 'pending'
      order by b.created_at`),
    getAuditLog({ limit: 12 }),
  ]);
  const series = bucketSeries(
    stats.daily.map((d) => ({ day: d.day, appointments: d.appointments, completed: 0, cancelled: 0, revenue_cents: d.gmv_cents })),
    "appointments",
  );
  const signups = bucketSeries(
    stats.daily.map((d) => ({ day: d.day, appointments: d.signups, completed: 0, cancelled: 0, revenue_cents: 0 })),
    "appointments",
  );
  const queue = [...pending];
  const otherCurrencies = stats.gmv_by_currency.filter((g) => g.currency !== stats.appointments.currency).length;

  return (
    <div className="animate-fade-in">
      <PageHeader eyebrow="Administración" title={`Hola de nuevo, ${profile.full_name.split(" ")[0]}`} description="Estado de la plataforma Tempo en los últimos 30 días." />
      <section className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Totales de la plataforma">
        <StatCard label="Negocios activos" value={stats.businesses.active} icon={Building2} hint={`${pluralize(stats.businesses.new, "nuevo")} este mes`} />
        <StatCard label="Usuarios" value={formatNumber(stats.users.total)} icon={Users} hint={`${pluralize(stats.users.new, "registro")} este mes`} />
        <StatCard label="Citas (30 días)" value={formatNumber(stats.appointments.total - stats.appointments.cancelled)} icon={CalendarCheck2} hint={pluralize(stats.appointments.cancelled, "cancelada")} />
        <StatCard
          label={`Valor de citas completadas (${stats.appointments.currency})`}
          value={formatMoney(stats.appointments.gmv_cents, stats.appointments.currency, { compact: true })}
          icon={CircleDollarSign}
          hint={otherCurrencies ? `Solo ${stats.appointments.currency} · ${otherCurrencies} ${otherCurrencies === 1 ? "moneda más" : "monedas más"} en Estadísticas` : "Visitas completadas, todos los negocios"}
        />
      </section>

      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2"><Hourglass className="size-4 text-warning" /> Pendientes de aprobación</CardTitle>
              <CardDescription>Los negocios nuevos permanecen ocultos hasta que se aprueban.</CardDescription>
            </div>
            <Link href="/admin/businesses?status=pending" className={buttonVariants({ variant: "ghost", size: "sm" })}>Revisar todos</Link>
          </CardHeader>
          <CardContent className="px-0 sm:px-0">
            {queue.length === 0 ? (
              <EmptyState compact icon={Building2} title="No hay pendientes" description="Ningún negocio está esperando revisión." />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {queue.map((b) => {
                  const owner = b.owner as unknown as { full_name: string; email: string } | null;
                  return (
                    <li key={b.id} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                      <BusinessLogo name={b.name} src={b.logo_url} size="sm" className="size-10 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <Link href={`/admin/businesses?id=${b.id}`} className="block truncate text-callout font-medium hover:underline">{b.name}</Link>
                        <div className="truncate text-footnote text-muted-foreground">
                          {(b.category as unknown as { name: string } | null)?.name ?? "Sin categoría"} · {owner?.full_name || owner?.email} · {timeAgo(b.created_at)}
                        </div>
                      </div>
                      <ApproveButton businessId={b.id} />
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Actividad reciente</CardTitle>
              <CardDescription>Registros, aprobaciones y cambios de administración</CardDescription>
            </div>
            <Link href="/admin/activity" className={buttonVariants({ variant: "ghost", size: "sm" })}>Ver todo</Link>
          </CardHeader>
          <CardContent className="max-h-[420px] overflow-y-auto px-0 sm:px-0">
            <ActivityFeed entries={activity} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ColumnChartCard title="Citas" description={`Reservadas por ${series.per} en toda la plataforma`} data={series.data} unit="citas" />
        <ColumnChartCard title="Registros" description={`Cuentas nuevas por ${signups.per}`} data={signups.data} unit="registros" />
      </div>
    </div>
  );
}
