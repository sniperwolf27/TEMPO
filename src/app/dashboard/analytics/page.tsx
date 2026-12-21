import type { Metadata } from "next";
import { Suspense } from "react";
import { format, parseISO } from "date-fns";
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
import { formatDuration, formatMoney, formatPercent, todayInZone } from "@/lib/format";
import { change, getBusinessAnalytics, resolveRange } from "@/lib/queries/business";

export const metadata: Metadata = { title: "Analytics" };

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
        title="Analytics"
        description={`${format(parseISO(range.fromDay), "MMM d, yyyy")} – ${format(parseISO(range.toDay), "MMM d, yyyy")} · vs. previous ${range.days} days`}
      />
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <RangePicker range={range} basePath="/dashboard/analytics" />
        <CustomRange basePath="/dashboard/analytics" from={range.fromDay} to={range.toDay} max={todayInZone(tz)} />
      </div>

      <section aria-label="Key metrics" className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Revenue" value={money(t.revenue_cents)} delta={change(t.revenue_cents, p.revenue_cents)} hint={`${money(t.projected_cents)} still scheduled`} />
        <StatCard label="Appointments" value={booked} delta={change(booked, prevBooked)} hint={formatDuration(t.booked_minutes) + " booked"} />
        <StatCard label="Average visit value" value={money(Math.round(avgValue))} delta={change(avgValue, prevAvg)} hint="Per completed visit" />
        <StatCard label="New customers" value={a.new_customers} delta={change(a.new_customers, prev.new_customers)} hint={`${t.customers} customers in total`} />
      </section>
      <section aria-label="Rates" className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Completion rate" value={formatPercent(ratio(t.completed, settled))} hint={`${t.completed} of ${settled} past visits`} />
        <StatCard label="No-show rate" value={formatPercent(ratio(t.no_show, settled))} hint={`${t.no_show} no-shows`} />
        <StatCard label="Cancellation rate" value={formatPercent(ratio(t.cancelled, t.appointments))} hint={`${t.cancelled} of ${t.appointments} bookings`} />
      </section>

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ColumnChartCard title="Appointments" description={`Per ${apptSeries.grain}, excluding cancellations`} data={apptSeries.data} unit="appointments" />
        <ColumnChartCard title="Revenue" description={`Completed visits per ${revSeries.grain}`} data={revSeries.data} unit="revenue" money={{ currency: business.currency }} />
        <ColumnChartCard
          title="Busiest days"
          description="Appointments by day of week"
          data={WEEKDAY_ORDER.map((w) => ({
            key: String(w),
            label: WEEKDAYS_SHORT[w],
            detail: WEEKDAYS[w],
            value: a.weekdays.find((x) => x.weekday === w)?.appointments ?? 0,
          }))}
          unit="appointments"
          height={200}
        />
        <ColumnChartCard
          title="Busiest hours"
          description="Appointments by start time"
          data={a.hours
            .filter((h) => a.hours.some((x) => x.appointments > 0) && h.hour >= Math.min(...a.hours.filter((x) => x.appointments > 0).map((x) => x.hour)) && h.hour <= Math.max(...a.hours.filter((x) => x.appointments > 0).map((x) => x.hour)))
            .map((h) => ({ key: String(h.hour), label: format(new Date(2000, 0, 1, h.hour), "ha"), detail: format(new Date(2000, 0, 1, h.hour), "h:mm a"), value: h.appointments }))}
          unit="appointments"
          height={200}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Services</CardTitle>
              <CardDescription>Share of bookings and revenue earned</CardDescription>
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
              emptyLabel="No bookings in this period."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Team</CardTitle>
              <CardDescription>Appointments, completions and revenue per person</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto px-0 sm:px-0">
            <table className="w-full min-w-[480px] text-subhead">
              <thead className="text-left text-footnote text-muted-foreground">
                <tr>
                  <th className="px-5 pb-2 font-medium sm:px-6">Team member</th>
                  <th className="px-2 pb-2 text-right font-medium">Booked</th>
                  <th className="px-2 pb-2 text-right font-medium">Done</th>
                  <th className="px-2 pb-2 text-right font-medium">No-show</th>
                  <th className="px-2 pb-2 text-right font-medium">Hours</th>
                  <th className="px-5 pb-2 text-right font-medium sm:px-6">Revenue</th>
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
                    <td className="px-2 py-2.5 text-right tabular">{(e.booked_minutes / 60).toFixed(1)}</td>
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
