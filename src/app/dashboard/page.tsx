import { requestTime } from "@/lib/clock";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { addDays, parseISO } from "date-fns";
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
import { db, requireBusiness } from "@/lib/auth";
import { bucketSeries } from "@/lib/analytics";
import { capitalize, format, formatDuration, formatInZone, formatMoney, startOfLocalDay, todayInZone, uses24h } from "@/lib/format";
import { NextAppointmentCard } from "@/components/dashboard/next-appointment-card";
import {
  change,
  getAppointmentsBetween,
  getBusinessAnalytics,
  getStaffEmployees,
  getStaffServices,
  resolveRange,
} from "@/lib/queries/business";
import { cn, pluralize } from "@/lib/utils";

export const metadata: Metadata = { title: "Panel" };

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
      db((tx) => tx<{ count: number }[]>`
        select count(*) from public.appointments
        where business_id = ${business.id} and status = 'pending' and starts_at >= ${new Date(nowMs).toISOString()}`),
      getStaffServices(business.id),
      getStaffEmployees(business.id),
    ]);

  const t = analytics.totals;
  const p = previous.totals;
  const hour = Number(formatInZone(new Date(nowMs), tz, "H"));
  const greeting =
    hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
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
  const pending = pendingCount[0]?.count ?? 0;
  // The appointment the team should be thinking about right now.
  const next =
    remainingToday.find((a) => a.status === "pending" || a.status === "confirmed") ??
    upcoming.find((a) => a.status === "pending" || a.status === "confirmed") ??
    null;
  const appointmentsSeries = bucketSeries(analytics.daily, "appointments");
  const revenueSeries = bucketSeries(analytics.daily, "revenue");
  const capacity = analytics.employees.reduce(
    (s, e) => s + e.booked_minutes,
    0,
  );

  const setup = [
    {
      done: services.length > 0,
      label: "Añade tu primer servicio",
      href: "/dashboard/services",
    },
    {
      done: team.length > 0,
      label: "Añade un miembro del equipo",
      href: "/dashboard/employees",
    },
    {
      done: team.some(
        (e) => e.service_ids.length > 0 && e.schedules.length > 0,
      ),
      label: "Asigna servicios y horario laboral",
      href: "/dashboard/employees",
    },
    {
      done: !!(business.logo_url && business.description),
      label: "Añade un logo y una descripción",
      href: "/dashboard/profile",
    },
  ];
  const setupDone = setup.every((s) => s.done);

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={capitalize(formatInZone(new Date(nowMs), tz, "EEEE d 'de' MMMM"))}
        title={`${greeting}, ${profile.full_name.split(" ")[0]}`}
        description={
          activeToday.length === 0
            ? "No hay citas agendadas para hoy."
            : `${pluralize(activeToday.length, "cita")} hoy · ${remainingToday.length} por atender`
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
                  ? "¡Bienvenido a Tempo! Vamos a dejarlo listo para recibir reservas."
                  : "Termina la configuración"}
              </CardTitle>
              <CardDescription>
                Los clientes podrán reservar cuando tengas un servicio y un
                miembro del equipo con horario laboral.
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

      {next && <NextAppointmentCard appointment={next} timezone={tz} nowMs={nowMs} />}


      <div className="mb-10 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <div>
              <CardTitle>Agenda de hoy</CardTitle>
              <CardDescription>
                {capitalize(formatInZone(new Date(nowMs), tz, "EEEE d 'de' MMMM"))}
              </CardDescription>
            </div>
            <Link
              href={`/dashboard/calendar?view=day&date=${today}`}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Abrir calendario
            </Link>
          </CardHeader>
          <CardContent className="px-0 sm:px-0">
            {todays.length === 0 ? (
              <EmptyState
                compact
                icon={CalendarCheck2}
                title="Un día tranquilo"
                description="No hay nada reservado para hoy. Las nuevas reservas aparecen aquí al instante."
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
                        {!uses24h(tz) && (
                          <div className="text-footnote text-muted-foreground">
                            {formatInZone(a.starts_at, tz, "a")}
                          </div>
                        )}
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
              <CardTitle>Próximas</CardTitle>
              <CardDescription>Próximos 7 días</CardDescription>
            </div>
            <Link
              href="/dashboard/appointments?when=upcoming"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Ver todas
            </Link>
          </CardHeader>
          <CardContent className="px-0 sm:px-0">
            {upcoming.length === 0 ? (
              <EmptyState
                compact
                icon={Clock3}
                title="Nada próximo"
                description="Comparte tu página de reservas para llenar tu agenda."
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

      <section
        aria-label="Hoy"
        className="mb-10 grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        <StatCard
          label="Hoy"
          value={activeToday.length}
          icon={CalendarCheck2}
          hint={`${remainingToday.length} por atender`}
        />
        <StatCard
          label="Valor de las citas de hoy"
          value={formatMoney(todaysRevenue, business.currency)}
          icon={CircleDollarSign}
          hint="Sin contar cancelaciones"
        />
        <Link
          href="/dashboard/appointments?status=pending&when=upcoming"
          className="rounded-2xl focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none"
        >
          <StatCard
            label="Por confirmar"
            value={pending}
            icon={Hourglass}
            hint={pending ? "Toca para revisar" : "Todo al día"}
            className={cn(
              "h-full transition-shadow hover:shadow-popover",
              pending > 0 && "ring-1 ring-warning-solid/40",
            )}
          />
        </Link>
        <StatCard
          label="Próximos 7 días"
          value={upcoming.length >= 8 ? "8+" : upcoming.length}
          icon={CalendarClock}
          hint="Citas próximas"
        />
      </section>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-title-2">Rendimiento</h2>
          <p className="text-subhead text-muted-foreground">
            {format(parseISO(range.fromDay), "d MMM")} –{" "}
            {format(parseISO(range.toDay), "d MMM yyyy")} · comparado con los{" "}
            {range.days} días anteriores
          </p>
        </div>
        <RangePicker range={range} basePath="/dashboard" />
      </div>

      <section
        aria-label="Totales"
        className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Ingresos"
          value={formatMoney(t.revenue_cents, business.currency)}
          icon={CircleDollarSign}
          delta={change(t.revenue_cents, p.revenue_cents)}
          hint="Visitas completadas"
        />
        <StatCard
          label="Citas"
          value={t.appointments - t.cancelled}
          icon={CalendarCheck2}
          delta={change(
            t.appointments - t.cancelled,
            p.appointments - p.cancelled,
          )}
          hint={t.cancelled === 1 ? "1 cancelada" : `${t.cancelled} canceladas`}
        />
        <StatCard
          label="Completadas"
          value={t.completed}
          icon={CheckCircle2}
          delta={change(t.completed, p.completed)}
          hint={t.no_show === 1 ? "1 ausencia" : `${t.no_show} ausencias`}
        />
        <StatCard
          label="Clientes"
          value={t.customers}
          icon={Users}
          delta={change(t.customers, p.customers)}
          hint={analytics.new_customers === 1 ? "1 nuevo" : `${analytics.new_customers} nuevos`}
        />
      </section>

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ColumnChartCard
          title="Citas"
          description={`Reservadas por ${appointmentsSeries.per}, sin cancelaciones`}
          data={appointmentsSeries.data}
          unit="citas"
        />
        <ColumnChartCard
          title="Ingresos"
          description={`Visitas completadas por ${revenueSeries.per}`}
          data={revenueSeries.data}
          unit="ingresos"
          money={{ currency: business.currency }}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Servicios populares</CardTitle>
              <CardDescription>Por citas reservadas</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarList
              items={analytics.services.slice(0, 6).map((s) => ({
                key: s.id,
                label: s.name,
                value: s.appointments,
                display: pluralize(s.appointments, "reserva"),
                secondary: formatMoney(s.revenue_cents, business.currency, {
                  compact: true,
                }),
              }))}
              emptyLabel="No hay reservas en este periodo."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Rendimiento del equipo</CardTitle>
              <CardDescription>
                {formatDuration(capacity)} reservados en total
              </CardDescription>
            </div>
            <Link
              href="/dashboard/analytics"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Detalles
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
                      {pluralize(e.completed, "visita completada", "visitas completadas")} · {e.no_shows}{" "}
                      {e.no_shows === 1 ? "ausencia" : "ausencias"}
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
                  Añade miembros al equipo para ver su rendimiento.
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
      title: "Tu negocio está en revisión",
      body: "Puedes terminar la configuración mientras el equipo de Tempo revisa tu negocio. Aparecerá públicamente cuando se apruebe.",
    },
    suspended: {
      title: "Tu negocio está suspendido",
      body: "Tu página de reservas está oculta y los clientes no pueden reservar. Contacta con soporte para resolverlo.",
    },
    deactivated: {
      title: "Tu negocio está desactivado",
      body: "Tu página de reservas está fuera de línea. Se conservan los datos existentes.",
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
            Motivo: {reason}
          </p>
        )}
      </div>
    </div>
  );
}
