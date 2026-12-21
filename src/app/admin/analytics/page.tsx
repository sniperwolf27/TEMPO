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
import { formatMoney, formatPercent } from "@/lib/format";
import { getPlatformAnalytics } from "@/lib/queries/admin";
import { change, resolveRange } from "@/lib/queries/business";

export const metadata: Metadata = { title: "Platform analytics · Admin" };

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
  const [a, p] = await Promise.all([getPlatformAnalytics(range.from, range.to), getPlatformAnalytics(range.previous.from, range.previous.to)]);
  const asDaily = (key: "appointments" | "signups" | "gmv_cents") =>
    a.daily.map((d) => ({ day: d.day, appointments: key === "gmv_cents" ? 0 : d[key], completed: 0, cancelled: 0, revenue_cents: key === "gmv_cents" ? d.gmv_cents : 0 }));
  const appts = bucketSeries(asDaily("appointments"), "appointments");
  const signups = bucketSeries(asDaily("signups"), "appointments");
  const gmv = bucketSeries(asDaily("gmv_cents"), "revenue");
  const booked = a.appointments.total - a.appointments.cancelled;
  const settled = a.appointments.completed + a.appointments.no_show;

  return (
    <div className="animate-fade-in">
      <PageHeader title="Platform analytics" description={`Marketplace activity, ${range.fromDay} to ${range.toDay} (UTC), compared with the previous ${range.days} days.`} actions={<RangePicker range={range} basePath="/admin/analytics" />} />
      <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Totals">
        <StatCard label="Appointments" value={booked.toLocaleString()} delta={change(booked, p.appointments.total - p.appointments.cancelled)} hint={`${formatPercent(a.appointments.total ? a.appointments.cancelled / a.appointments.total : 0)} cancelled`} />
        <StatCard label="Completed bookings value" value={formatMoney(a.appointments.gmv_cents, "USD", { compact: true })} delta={change(a.appointments.gmv_cents, p.appointments.gmv_cents)} hint={`${a.appointments.completed.toLocaleString()} completed`} />
        <StatCard label="New users" value={a.users.new} delta={change(a.users.new, p.users.new)} hint={`${a.users.total.toLocaleString()} total · ${a.users.inactive} deactivated`} />
        <StatCard label="New businesses" value={a.businesses.new} delta={change(a.businesses.new, p.businesses.new)} hint={`${a.businesses.active} active · ${a.businesses.pending} pending`} />
      </section>
      <section className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Rates">
        <StatCard label="No-show rate" value={formatPercent(settled ? a.appointments.no_show / settled : 0)} hint={`${a.appointments.no_show} no-shows`} />
        <StatCard label="Customers" value={a.users.customers.toLocaleString()} hint={`${a.users.business_owners} business owners · ${a.users.admins} admins`} />
        <StatCard label="Suspended / deactivated" value={`${a.businesses.suspended} / ${a.businesses.deactivated}`} hint="Businesses hidden from customers" />
      </section>
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ColumnChartCard title="Appointments" description={`Booked per ${appts.grain}`} data={appts.data} unit="appointments" />
        <ColumnChartCard title="Completed bookings value" description={`Per ${gmv.grain}`} data={gmv.data} unit="value" money={{ currency: "USD" }} />
        <ColumnChartCard title="Sign-ups" description={`New accounts per ${signups.grain}`} data={signups.data} unit="sign-ups" height={200} />
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Categories</CardTitle>
              <CardDescription>Appointments booked per category</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarList
              items={a.categories.filter((c) => c.businesses > 0).map((c) => ({ key: c.id, label: c.name, value: c.appointments, display: c.appointments.toLocaleString(), secondary: `${c.businesses} biz` }))}
            />
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Top businesses</CardTitle>
            <CardDescription>By appointments in this period</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto px-0 sm:px-0">
          <table className="w-full min-w-[420px] text-subhead">
            <thead className="text-left text-footnote text-muted-foreground">
              <tr>
                <th className="px-5 pb-2 font-medium sm:px-6">Business</th>
                <th className="px-3 pb-2 text-right font-medium">Appointments</th>
                <th className="px-5 pb-2 text-right font-medium sm:px-6">Completed value</th>
              </tr>
            </thead>
            <tbody>
              {a.top_businesses.map((b) => (
                <tr key={b.id} className="border-t border-border-subtle">
                  <td className="px-5 py-2.5 sm:px-6"><Link href={`/admin/businesses?id=${b.id}`} className="font-medium hover:underline">{b.name}</Link></td>
                  <td className="px-3 py-2.5 text-right tabular">{b.appointments.toLocaleString()}</td>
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
