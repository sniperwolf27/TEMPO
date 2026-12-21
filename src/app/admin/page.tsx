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
import { requireAdmin } from "@/lib/auth";
import { bucketSeries } from "@/lib/analytics";
import { formatMoney, timeAgo } from "@/lib/format";
import { getAuditLog, getPlatformAnalytics } from "@/lib/queries/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Platform admin" };

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="dashboard" />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const profile = await requireAdmin();
  const supabase = await createClient();
  const now = new Date();
  const from = subDays(now, 30);
  const [stats, pending, activity] = await Promise.all([
    getPlatformAnalytics(from, now),
    supabase
      .from("businesses")
      .select("id, name, slug, logo_url, city, created_at, category:business_categories(name), owner:profiles!businesses_owner_id_fkey(full_name, email)")
      .eq("status", "pending")
      .order("created_at"),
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
  const queue = pending.data ?? [];

  return (
    <div className="animate-fade-in">
      <PageHeader eyebrow="Platform admin" title={`Welcome back, ${profile.full_name.split(" ")[0]}`} description="Health of the Tempo marketplace over the last 30 days." />
      <section className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Platform totals">
        <StatCard label="Active businesses" value={stats.businesses.active} icon={Building2} hint={`${stats.businesses.new} new this month`} />
        <StatCard label="Users" value={stats.users.total.toLocaleString()} icon={Users} hint={`${stats.users.new} signed up this month`} />
        <StatCard label="Appointments (30d)" value={(stats.appointments.total - stats.appointments.cancelled).toLocaleString()} icon={CalendarCheck2} hint={`${stats.appointments.cancelled} cancelled`} />
        <StatCard label="Completed bookings value" value={formatMoney(stats.appointments.gmv_cents, "USD", { compact: true })} icon={CircleDollarSign} hint="Completed visits, all businesses" />
      </section>

      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2"><Hourglass className="size-4 text-warning" /> Awaiting approval</CardTitle>
              <CardDescription>New businesses stay hidden until approved.</CardDescription>
            </div>
            <Link href="/admin/businesses?status=pending" className={buttonVariants({ variant: "ghost", size: "sm" })}>Review all</Link>
          </CardHeader>
          <CardContent className="px-0 sm:px-0">
            {queue.length === 0 ? (
              <EmptyState compact icon={Building2} title="Queue is clear" description="No businesses are waiting for review." />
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
                          {(b.category as unknown as { name: string } | null)?.name ?? "Uncategorized"} · {owner?.full_name || owner?.email} · {timeAgo(b.created_at)}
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
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>Sign-ups, approvals and admin changes</CardDescription>
            </div>
            <Link href="/admin/activity" className={buttonVariants({ variant: "ghost", size: "sm" })}>See all</Link>
          </CardHeader>
          <CardContent className="max-h-[420px] overflow-y-auto px-0 sm:px-0">
            <ActivityFeed entries={activity} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ColumnChartCard title="Appointments" description={`Booked per ${series.grain} across the platform`} data={series.data} unit="appointments" />
        <ColumnChartCard title="Sign-ups" description={`New accounts per ${signups.grain}`} data={signups.data} unit="sign-ups" />
      </div>
    </div>
  );
}
