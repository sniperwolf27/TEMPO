import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarList } from "@/components/charts/bar-list";
import { ColumnChartCard } from "@/components/charts/chart-card";
import { RangePicker } from "@/components/dashboard/range-picker";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { requireAdmin } from "@/lib/auth";
import { bucketSeries } from "@/lib/analytics";
import { pluralize } from "@/lib/utils";
import { format, formatMoney, formatNumber, formatPercent } from "@/lib/format";
import { Segmented } from "@/components/ui/segmented";
import { parseISO } from "date-fns";
import { getPlatformAnalytics } from "@/lib/queries/admin";
import { change, resolveRange } from "@/lib/queries/business";

export const metadata: Metadata = { title: "Estadísticas · Admin" };

export default function AdminAnalyticsPage(props: PageProps<"/admin/analytics">) {
  return (
    <Suspense fallback={<PageSkeleton variant="dashboard" />}>
      <Analytics {...props} />
    </Suspense>
  );
}

async function Analytics({ searchParams }: PageProps<"/admin/analytics">) {
  const sp = await searchParams;
  await requireAdmin();
  const range = resolveRange(sp, "UTC", "30d");
  const requested = typeof sp.currency === "string" && /^[A-Za-z]{3}$/.test(sp.currency) ? sp.currency.toUpperCase() : undefined;
  const [a, p] = await Promise.all([
    getPlatformAnalytics(range.from, range.to, requested),
    getPlatformAnalytics(range.previous.from, range.previous.to, requested),
  ]);
  const currency = a.appointments.currency;
  const currencies = [...new Set([currency, ...a.gmv_by_currency.map((g) => g.currency)])];
  const currencyHref = (c: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "currency") q.set(k, v);
    q.set("currency", c);
    return `/admin/analytics?${q}`;
  };
  const asDaily = (key: "appointments" | "signups" | "gmv_cents") =>
    a.daily.map((d) => ({ day: d.day, appointments: key === "gmv_cents" ? 0 : d[key], completed: 0, cancelled: 0, revenue_cents: key === "gmv_cents" ? d.gmv_cents : 0 }));
  const appts = bucketSeries(asDaily("appointments"), "appointments");
  const signups = bucketSeries(asDaily("signups"), "appointments");
  const gmv = bucketSeries(asDaily("gmv_cents"), "revenue");
  const booked = a.appointments.total - a.appointments.cancelled;
  const settled = a.appointments.completed + a.appointments.no_show;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Estadísticas de la plataforma"
        description={`Actividad del ${format(parseISO(range.fromDay), "d MMM yyyy")} al ${format(parseISO(range.toDay), "d MMM yyyy")} (UTC), frente a los ${range.days} días anteriores.`}
        actions={<RangePicker range={range} basePath="/admin/analytics" params={{ currency: requested }} />}
      />
      {currencies.length > 1 && (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <span className="text-subhead text-muted-foreground">Moneda de los importes:</span>
          <Segmented ariaLabel="Moneda" value={currency} size="sm" options={currencies.map((c) => ({ value: c, label: c, href: currencyHref(c) }))} />
          <span className="text-footnote text-muted-foreground">
            {a.gmv_by_currency.map((g) => `${formatMoney(g.cents, g.currency, { compact: true })} ${g.currency}`).join(" · ")}
          </span>
        </div>
      )}
      <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Totales">
        <StatCard label="Citas" value={formatNumber(booked)} delta={change(booked, p.appointments.total - p.appointments.cancelled)} hint={`${formatPercent(a.appointments.total ? a.appointments.cancelled / a.appointments.total : 0)} canceladas`} />
        <StatCard label={`Valor completado (${currency})`} value={formatMoney(a.appointments.gmv_cents, currency, { compact: true })} delta={change(a.appointments.gmv_cents, p.appointments.gmv_cents)} hint={`${formatNumber(a.appointments.completed)} citas completadas en total`} />
        <StatCard label="Usuarios nuevos" value={a.users.new} delta={change(a.users.new, p.users.new)} hint={`${formatNumber(a.users.total)} en total · ${pluralize(a.users.inactive, "desactivado")}`} />
        <StatCard label="Negocios nuevos" value={a.businesses.new} delta={change(a.businesses.new, p.businesses.new)} hint={`${pluralize(a.businesses.active, "activo")} · ${pluralize(a.businesses.pending, "pendiente")}`} />
      </section>
      <section className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Tasas">
        <StatCard label="Tasa de ausencias" value={formatPercent(settled ? a.appointments.no_show / settled : 0)} hint={pluralize(a.appointments.no_show, "ausencia")} />
        <StatCard label="Clientes" value={formatNumber(a.users.customers)} hint={`${pluralize(a.users.business_owners, "dueño de negocio", "dueños de negocio")} · ${pluralize(a.users.admins, "administrador")}`} />
        <StatCard label="Suspendidos / desactivados" value={`${a.businesses.suspended} / ${a.businesses.deactivated}`} hint="Negocios ocultos para los clientes" />
      </section>
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ColumnChartCard title="Citas" description={`Reservadas por ${appts.per}`} data={appts.data} unit="citas" />
        <ColumnChartCard title={`Valor completado (${currency})`} description={`Por ${gmv.per}, solo citas en ${currency}`} data={gmv.data} unit="ventas" money={{ currency }} />
        <ColumnChartCard title="Registros" description={`Cuentas nuevas por ${signups.per}`} data={signups.data} unit="registros" height={200} />
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Categorías</CardTitle>
              <CardDescription>Citas reservadas por categoría</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarList
              items={a.categories.filter((c) => c.businesses > 0).map((c) => ({ key: c.id, label: c.name, value: c.appointments, display: formatNumber(c.appointments), secondary: `${c.businesses} ${c.businesses === 1 ? "negocio" : "negocios"}` }))}
            />
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Negocios destacados</CardTitle>
            <CardDescription>Por citas en este periodo</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto px-0 sm:px-0">
          <table className="w-full min-w-[420px] text-subhead">
            <thead className="text-left text-footnote text-muted-foreground">
              <tr>
                <th className="px-5 pb-2 font-medium sm:px-6">Negocio</th>
                <th className="px-3 pb-2 text-right font-medium">Citas</th>
                <th className="px-5 pb-2 text-right font-medium sm:px-6">Valor completado</th>
              </tr>
            </thead>
            <tbody>
              {a.top_businesses.map((b) => (
                <tr key={b.id} className="border-t border-border-subtle">
                  <td className="px-5 py-2.5 sm:px-6"><Link href={`/admin/businesses?id=${b.id}`} className="font-medium hover:underline">{b.name}</Link></td>
                  <td className="px-3 py-2.5 text-right tabular">{formatNumber(b.appointments)}</td>
                  <td className="px-5 py-2.5 text-right tabular sm:px-6">{formatMoney(b.revenue_cents, b.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
