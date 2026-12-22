import type { Metadata } from "next";
import { Suspense } from "react";
import { parseISO } from "date-fns";
import { BarList } from "@/components/charts/bar-list";
import { ColumnChartCard } from "@/components/charts/chart-card";
import { CustomRange } from "@/components/dashboard/custom-range";
import { RangePicker } from "@/components/dashboard/range-picker";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { requireBusiness } from "@/lib/auth";
import { bucketSeries } from "@/lib/analytics";
import { WEEKDAY_ORDER, WEEKDAYS, WEEKDAYS_SHORT } from "@/lib/constants";
import { pluralize } from "@/lib/utils";
import { format, formatDuration, formatMoney, formatPercent, todayInZone } from "@/lib/format";
import { change, getBusinessAnalytics, resolveRange } from "@/lib/queries/business";

export const metadata: Metadata = { title: "Estadísticas" };

export default function AnalyticsPage(props: PageProps<"/dashboard/analytics">) {
  return (
    <Suspense fallback={<PageSkeleton variant="dashboard" />}>
      <Analytics {...props} />
    </Suspense>
  );
}

async function Analytics({ searchParams }: PageProps<"/dashboard/analytics">) {
  const sp = await searchParams;
  const { business } = await requireBusiness();
  const tz = business.timezone;
  const range = resolveRange(sp, tz, "30d");
  const [a, prev] = await Promise.all([
    getBusinessAnalytics(business.id, range.from, range.to),
    getBusinessAnalytics(business.id, range.previous.from, range.previous.to),
  ]);
  const t = a.totals;
  const p = prev.totals;
  const money = (c: number) => formatMoney(c, business.currency);
  const ratio = (n: number, d: number) => (d ? n / d : 0);
  const booked = t.appointments - t.cancelled;
  const prevBooked = p.appointments - p.cancelled;
  const settled = t.completed + t.no_show;
  const avgValue = ratio(t.revenue_cents, t.completed);
  const prevAvg = ratio(p.revenue_cents, p.completed);
  const apptSeries = bucketSeries(a.daily, "appointments");
  const revSeries = bucketSeries(a.daily, "revenue");
  const serviceTotal = a.services.reduce((s, x) => s + x.appointments, 0);

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Estadísticas"
        description={`${format(parseISO(range.fromDay), "d MMM yyyy")} – ${format(parseISO(range.toDay), "d MMM yyyy")} · frente a los ${range.days} días anteriores`}
      />
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <RangePicker range={range} basePath="/dashboard/analytics" />
        <CustomRange basePath="/dashboard/analytics" from={range.fromDay} to={range.toDay} max={todayInZone(tz)} />
      </div>

      <section aria-label="Métricas clave" className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Ingresos" value={money(t.revenue_cents)} delta={change(t.revenue_cents, p.revenue_cents)} hint={`${money(t.projected_cents)} aún agendados`} />
        <StatCard label="Citas" value={booked} delta={change(booked, prevBooked)} hint={formatDuration(t.booked_minutes) + " reservados"} />
        <StatCard label="Valor medio por visita" value={money(Math.round(avgValue))} delta={change(avgValue, prevAvg)} hint="Por visita completada" />
        <StatCard label="Clientes nuevos" value={a.new_customers} delta={change(a.new_customers, prev.new_customers)} hint={`${pluralize(t.customers, "cliente")} en total`} />
      </section>
      <section aria-label="Tasas" className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Tasa de asistencia" value={formatPercent(ratio(t.completed, settled))} hint={`${t.completed} de ${settled} visitas pasadas`} />
        <StatCard label="Tasa de ausencias" value={formatPercent(ratio(t.no_show, settled))} hint={pluralize(t.no_show, "ausencia")} />
        <StatCard label="Tasa de cancelación" value={formatPercent(ratio(t.cancelled, t.appointments))} hint={`${t.cancelled} de ${t.appointments} reservas`} />
      </section>

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ColumnChartCard title="Citas" description={`Por ${apptSeries.per}, sin cancelaciones`} data={apptSeries.data} unit="citas" />
        <ColumnChartCard title="Ingresos" description={`Visitas completadas por ${revSeries.per}`} data={revSeries.data} unit="ingresos" money={{ currency: business.currency }} />
        <ColumnChartCard
          title="Días con más actividad"
          description="Citas por día de la semana"
          data={WEEKDAY_ORDER.map((w) => ({
            key: String(w),
            label: WEEKDAYS_SHORT[w],
            detail: WEEKDAYS[w],
            value: a.weekdays.find((x) => x.weekday === w)?.appointments ?? 0,
          }))}
          unit="citas"
          height={200}
        />
        <ColumnChartCard
          title="Horas con más actividad"
          description="Citas por hora de inicio"
          data={a.hours
            .filter((h) => a.hours.some((x) => x.appointments > 0) && h.hour >= Math.min(...a.hours.filter((x) => x.appointments > 0).map((x) => x.hour)) && h.hour <= Math.max(...a.hours.filter((x) => x.appointments > 0).map((x) => x.hour)))
            .map((h) => ({ key: String(h.hour), label: format(new Date(2000, 0, 1, h.hour), "H:mm"), detail: format(new Date(2000, 0, 1, h.hour), "h:mm a"), value: h.appointments }))}
          unit="citas"
          height={200}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Servicios</CardTitle>
              <CardDescription>Porcentaje de reservas e ingresos generados</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarList
              items={a.services.map((s) => ({
                key: s.id,
                label: s.name,
                value: s.appointments,
                display: `${s.appointments} · ${formatPercent(ratio(s.appointments, serviceTotal))}`,
                secondary: money(s.revenue_cents),
              }))}
              emptyLabel="No hay reservas en este periodo."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Equipo</CardTitle>
              <CardDescription>Citas, visitas completadas e ingresos por persona</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto px-0 sm:px-0">
            <table className="w-full min-w-[480px] text-subhead">
              <thead className="text-left text-footnote text-muted-foreground">
                <tr>
                  <th className="px-5 pb-2 font-medium sm:px-6">Miembro</th>
                  <th className="px-2 pb-2 text-right font-medium">Reservadas</th>
                  <th className="px-2 pb-2 text-right font-medium">Completadas</th>
                  <th className="px-2 pb-2 text-right font-medium">Ausencias</th>
                  <th className="px-2 pb-2 text-right font-medium">Horas</th>
                  <th className="px-5 pb-2 text-right font-medium sm:px-6">Ingresos</th>
                </tr>
              </thead>
              <tbody>
                {a.employees.map((e) => (
                  <tr key={e.id} className="border-t border-border-subtle">
                    <td className="px-5 py-2.5 sm:px-6">
                      <span className="inline-flex items-center gap-2"><Avatar name={e.name} color={e.color} size="xs" /> {e.name}</span>
                    </td>
                    <td className="px-2 py-2.5 text-right tabular">{e.appointments}</td>
                    <td className="px-2 py-2.5 text-right tabular">{e.completed}</td>
                    <td className="px-2 py-2.5 text-right tabular">{e.no_shows}</td>
                    <td className="px-2 py-2.5 text-right tabular">{(e.booked_minutes / 60).toLocaleString("es-MX", { maximumFractionDigits: 1 })}</td>
                    <td className="px-5 py-2.5 text-right font-medium tabular sm:px-6">{money(e.revenue_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
