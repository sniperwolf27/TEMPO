import { requestTime } from "@/lib/clock";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { addDays, format, parseISO } from "date-fns";
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Hourglass,
  PartyPopper,
  Users,
} from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { ColumnChartCard } from "@/components/charts/chart-card";
import { NewAppointmentDialog } from "@/components/dashboard/new-appointment-dialog";
import { RangePicker } from "@/components/dashboard/range-picker";
import { QuickStatusActions } from "@/components/dashboard/status-actions";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireBusiness } from "@/lib/auth";
import { bucketSeries } from "@/lib/analytics";
import {
  formatDuration,
  formatInZone,
  formatMoney,
  startOfLocalDay,
  todayInZone,
} from "@/lib/format";
import {
  change,
  getAppointmentsBetween,
  getBusinessAnalytics,
  getStaffEmployees,
  getStaffServices,
  resolveRange,
} from "@/lib/queries/business";
import { createClient } from "@/lib/supabase/server";
import { cn, pluralize } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardOverview(props: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<PageSkeleton variant="dashboard" />}>
      <DashboardOverviewContent {...props} />
    </Suspense>
  );
}

async function DashboardOverviewContent({
  searchParams,
}: PageProps<"/dashboard">) {
  const sp = await searchParams;
  const { business, profile, isManager } = await requireBusiness();
  const tz = business.timezone;
  const range = resolveRange(sp, tz, "30d");
  const today = todayInZone(tz);
  const tomorrow = format(addDays(parseISO(today), 1), "yyyy-MM-dd");
  const weekAhead = format(addDays(parseISO(today), 8), "yyyy-MM-dd");
  const supabase = await createClient();
  const nowMs = requestTime();

  const [analytics, previous, todays, upcoming, pendingCount, services, team] =
    await Promise.all([
      getBusinessAnalytics(business.id, range.from, range.to),
      getBusinessAnalytics(business.id, range.previous.from, range.previous.to),
      getAppointmentsBetween(
        business.id,
        startOfLocalDay(today, tz),
        startOfLocalDay(tomorrow, tz),
      ),
      getAppointmentsBetween(
        business.id,
        startOfLocalDay(tomorrow, tz),
        startOfLocalDay(weekAhead, tz),
        {
          statuses: ["pending", "confirmed"],
          limit: 8,
        },
      ),
      supabase
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("business_id", business.id)
        .eq("status", "pending")
        .gte("starts_at", new Date(nowMs).toISOString()),
      getStaffServices(business.id),
      getStaffEmployees(business.id),
    ]);

  const t = analytics.totals;
  const p = previous.totals;
  const hour = Number(formatInZone(new Date(nowMs), tz, "H"));
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const activeToday = todays.filter((a) => a.status !== "cancelled");
  const remainingToday = activeToday.filter(
    (a) =>
      new Date(a.ends_at).getTime() > nowMs &&
      a.status !== "no_show" &&
      a.status !== "completed",
  );
  const todaysRevenue = activeToday
    .filter((a) => a.status !== "no_show")
    .reduce((sum, a) => sum + a.price_cents, 0);
  const pending = pendingCount.count ?? 0;
  const appointmentsSeries = bucketSeries(analytics.daily, "appointments");
  const revenueSeries = bucketSeries(analytics.daily, "revenue");
  const capacity = analytics.employees.reduce(
    (s, e) => s + e.booked_minutes,
    0,
  );

  const setup = [
    {
      done: services.length > 0,
      label: "Add your first service",
      href: "/dashboard/services",
    },
    {
      done: team.length > 0,
      label: "Add a team member",
      href: "/dashboard/employees",
    },
    {
      done: team.some(
        (e) => e.service_ids.length > 0 && e.schedules.length > 0,
      ),
      label: "Assign services and working hours",
      href: "/dashboard/employees",
    },
    {
      done: !!(business.logo_url && business.description),
      label: "Add a logo and description",
      href: "/dashboard/profile",
    },
  ];
  const setupDone = setup.every((s) => s.done);

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={formatInZone(new Date(nowMs), tz, "EEEE, MMMM d")}
        title={`${greeting}, ${profile.full_name.split(" ")[0]}`}
        description={
          activeToday.length === 0
            ? "No appointments on the books today."
            : `${pluralize(activeToday.length, "appointment")} today · ${remainingToday.length} still to come`
        }
        actions={
          <NewAppointmentDialog
            businessId={business.id}
            timezone={tz}
            currency={business.currency}
            services={services}
            team={team}
            canCreateCustomers={isManager}
          />
        }
      />

      {business.status !== "active" && (
        <StatusBanner
          status={business.status}
          reason={business.status_reason}
        />
      )}

      {!setupDone && (
        <Card className="mb-6 border-primary/20 bg-primary-tint/40">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                {sp.welcome ? (
                  <PartyPopper className="size-5 text-primary" />
                ) : null}
                {sp.welcome
                  ? "Welcome to Tempo! Let’s get you bookable."
                  : "Finish setting up"}
              </CardTitle>
              <CardDescription>
                Customers can book once you have a service and a team member
                with working hours.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {setup.map((s) => (
                <li key={s.label}>
                  <Link
                    href={s.href}
                    className="flex items-center gap-3 rounded-xl bg-surface px-4 py-3 text-callout shadow-card transition-colors hover:bg-fill/40"
                  >
                    <CheckCircle2
                      className={cn(
                        "size-5",
                        s.done ? "text-success" : "text-border",
                      )}
                    />
                    <span
                      className={cn(
                        s.done && "text-muted-foreground line-through",
                      )}
                    >
                      {s.label}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      <section
        aria-label="Today"
        className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Today"
          value={activeToday.length}
          icon={CalendarCheck2}
          hint={`${remainingToday.length} remaining`}
        />
        <StatCard
          label="Today’s bookings value"
          value={formatMoney(todaysRevenue, business.currency)}
          icon={CircleDollarSign}
          hint="Excludes cancellations"
        />
        <Link
          href="/dashboard/appointments?status=pending&when=upcoming"
          className="rounded-2xl focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none"
        >
          <StatCard
            label="Awaiting confirmation"
            value={pending}
            icon={Hourglass}
            hint={pending ? "Tap to review" : "All caught up"}
            className={cn(
              "h-full transition-shadow hover:shadow-popover",
              pending > 0 && "ring-1 ring-warning-solid/40",
            )}
          />
        </Link>
        <StatCard
          label="Next 7 days"
          value={upcoming.length >= 8 ? "8+" : upcoming.length}
          icon={CalendarClock}
          hint="Upcoming appointments"
        />
      </section>

      <div className="mb-10 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <div>
              <CardTitle>Today’s schedule</CardTitle>
              <CardDescription>
                {formatInZone(new Date(nowMs), tz, "EEEE, MMMM d")}
              </CardDescription>
            </div>
            <Link
              href={`/dashboard/calendar?view=day&date=${today}`}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Open calendar
            </Link>
          </CardHeader>
          <CardContent className="px-0 sm:px-0">
            {todays.length === 0 ? (
              <EmptyState
                compact
                icon={CalendarCheck2}
                title="A quiet day"
                description="Nothing booked for today. New bookings show up here instantly."
              />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {todays.map((a) => {
                  const past = new Date(a.ends_at).getTime() < nowMs;
                  return (
                    <li
                      key={a.id}
                      className={cn(
                        "flex items-center gap-3 px-5 py-3 sm:px-6",
                        (a.status === "cancelled" || past) && "opacity-60",
                      )}
                    >
                      <div className="w-16 shrink-0 tabular">
                        <div className="text-callout font-semibold">
                          {formatInZone(a.starts_at, tz, "h:mm")}
                        </div>
                        <div className="text-footnote text-muted-foreground">
                          {formatInZone(a.starts_at, tz, "a")}
                        </div>
                      </div>
                      <span
                        className="h-10 w-1 shrink-0 rounded-full"
                        style={{
                          background: a.employee?.color ?? "var(--border)",
                        }}
                        aria-hidden
                      />
                      <Link
                        href={`/dashboard/appointments?id=${a.id}`}
                        className="min-w-0 flex-1 rounded-lg focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <div className="truncate text-callout font-medium">
                          {a.customer?.full_name}
                        </div>
                        <div className="truncate text-subhead text-muted-foreground">
                          {a.service_name} · {a.employee?.full_name}
                        </div>
                      </Link>
                      <div className="hidden sm:block">
                        <StatusBadge status={a.status} />
                      </div>
                      <QuickStatusActions
                        id={a.id}
                        status={a.status}
                        startsAt={a.starts_at}
                        nowMs={nowMs}
                      />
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
              <CardTitle>Coming up</CardTitle>
              <CardDescription>Next 7 days</CardDescription>
            </div>
            <Link
              href="/dashboard/appointments?when=upcoming"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              See all
            </Link>
          </CardHeader>
          <CardContent className="px-0 sm:px-0">
            {upcoming.length === 0 ? (
              <EmptyState
                compact
                icon={Clock3}
                title="Nothing upcoming"
                description="Share your booking page to fill your calendar."
              />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {upcoming.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/dashboard/appointments?id=${a.id}`}
                      className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-fill/30 sm:px-6"
                    >
                      <div className="w-12 shrink-0 text-center">
                        <div className="text-caption font-semibold text-destructive uppercase">
                          {formatInZone(a.starts_at, tz, "EEE")}
                        </div>
                        <div className="text-title-3 leading-none tabular">
                          {formatInZone(a.starts_at, tz, "d")}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-callout font-medium">
                          {a.customer?.full_name}
                        </div>
                        <div className="truncate text-subhead text-muted-foreground">
                          {formatInZone(a.starts_at, tz, "h:mm a")} ·{" "}
                          {a.service_name}
                        </div>
                      </div>
                      {a.status === "pending" && (
                        <StatusBadge status="pending" />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-title-2">Performance</h2>
          <p className="text-subhead text-muted-foreground">
            {format(parseISO(range.fromDay), "MMM d")} –{" "}
            {format(parseISO(range.toDay), "MMM d, yyyy")} · compared with the
            previous {range.days} days
          </p>
        </div>
        <RangePicker range={range} basePath="/dashboard" />
      </div>

      <section
        aria-label="Totals"
        className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Revenue"
          value={formatMoney(t.revenue_cents, business.currency)}
          icon={CircleDollarSign}
          delta={change(t.revenue_cents, p.revenue_cents)}
          hint="Completed visits"
        />
        <StatCard
          label="Appointments"
          value={t.appointments - t.cancelled}
          icon={CalendarCheck2}
          delta={change(
            t.appointments - t.cancelled,
            p.appointments - p.cancelled,
          )}
          hint={`${t.cancelled} cancelled`}
        />
        <StatCard
          label="Completed"
          value={t.completed}
          icon={CheckCircle2}
          delta={change(t.completed, p.completed)}
          hint={`${t.no_show} no-shows`}
        />
        <StatCard
          label="Customers"
          value={t.customers}
          icon={Users}
          delta={change(t.customers, p.customers)}
          hint={`${analytics.new_customers} new`}
        />
      </section>

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ColumnChartCard
          title="Appointments"
          description={`Booked per ${appointmentsSeries.grain}, excluding cancellations`}
          data={appointmentsSeries.data}
          unit="appointments"
        />
        <ColumnChartCard
          title="Revenue"
          description={`Completed visits per ${revenueSeries.grain}`}
          data={revenueSeries.data}
          unit="revenue"
          money={{ currency: business.currency }}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Popular services</CardTitle>
              <CardDescription>By appointments booked</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarList
              items={analytics.services.slice(0, 6).map((s) => ({
                key: s.id,
                label: s.name,
                value: s.appointments,
                display: pluralize(s.appointments, "booking"),
                secondary: formatMoney(s.revenue_cents, business.currency, {
                  compact: true,
                }),
              }))}
              emptyLabel="No bookings in this period."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Team performance</CardTitle>
              <CardDescription>
                {formatDuration(capacity)} booked in total
              </CardDescription>
            </div>
            <Link
              href="/dashboard/analytics"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Details
            </Link>
          </CardHeader>
          <CardContent className="px-0 sm:px-0">
            <ul className="divide-y divide-border-subtle">
              {analytics.employees.map((e) => (
                <li
                  key={e.id}
                  className="flex items-center gap-3 px-5 py-3 sm:px-6"
                >
                  <Avatar name={e.name} color={e.color} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-callout font-medium">
                      {e.name}
                    </div>
                    <div className="text-footnote text-muted-foreground">
                      {pluralize(e.completed, "visit")} completed · {e.no_shows}{" "}
                      no-shows
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-callout font-semibold tabular">
                      {formatMoney(e.revenue_cents, business.currency)}
                    </div>
                    <div className="text-footnote text-muted-foreground tabular">
                      {formatDuration(e.booked_minutes)}
                    </div>
                  </div>
                </li>
              ))}
              {analytics.employees.length === 0 && (
                <li className="px-6 py-6 text-center text-callout text-muted-foreground">
                  Add team members to see their performance.
                </li>
              )}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatusBanner({
  status,
  reason,
}: {
  status: string;
  reason: string | null;
}) {
  const copy: Record<string, { title: string; body: string }> = {
    pending: {
      title: "Your business is under review",
      body: "You can finish setting up while the Tempo team reviews your listing. It will appear publicly once approved.",
    },
    suspended: {
      title: "Your business is suspended",
      body: "Your booking page is hidden and customers can’t book. Contact support to resolve this.",
    },
    deactivated: {
      title: "Your business is deactivated",
      body: "Your booking page is offline. Existing data is kept.",
    },
  };
  const c = copy[status];
  if (!c) return null;
  return (
    <div
      role="status"
      className={cn(
        "mb-6 flex gap-3 rounded-2xl px-5 py-4",
        status === "pending" ? "bg-warning-tint" : "bg-destructive-tint",
      )}
    >
      <AlertTriangle
        className={cn(
          "mt-0.5 size-5 shrink-0",
          status === "pending" ? "text-warning" : "text-destructive",
        )}
      />
      <div>
        <div className="text-callout font-semibold">{c.title}</div>
        <p className="text-subhead text-secondary-foreground">{c.body}</p>
        {reason && (
          <p className="mt-1 text-subhead text-secondary-foreground">
            Reason: {reason}
          </p>
        )}
      </div>
    </div>
  );
}
