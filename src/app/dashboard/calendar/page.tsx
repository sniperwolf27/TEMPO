import { requestTime } from "@/lib/clock";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { userAgent } from "next/server";
import { Suspense } from "react";
import { addDays, endOfMonth, endOfWeek, isValid, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { CalendarView } from "@/components/dashboard/calendar/calendar-view";
import { Skeleton } from "@/components/ui/skeleton";
import { db, requireBusiness } from "@/lib/auth";
import { format, startOfLocalDay, todayInZone } from "@/lib/format";
import { getAppointmentsBetween, getScheduleExceptions, getStaffEmployees, getStaffServices } from "@/lib/queries/business";

export const metadata: Metadata = { title: "Calendario" };

export type CalendarMode = "day" | "week" | "month";

export default function CalendarPage(props: PageProps<"/dashboard/calendar">) {
  return (
    <Suspense
      fallback={
        <div className="grid gap-4">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-[640px] rounded-2xl" />
        </div>
      }
    >
      <CalendarContent {...props} />
    </Suspense>
  );
}

async function CalendarContent({ searchParams }: PageProps<"/dashboard/calendar">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const { business, isManager } = await requireBusiness();
  const tz = business.timezone;
  const today = todayInZone(tz);
  const requested = one("date");
  const date = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && isValid(parseISO(requested)) ? requested : today;
  const requestedView = one("view");
  // Phones open on the day view: a 7-column week is unreadable at that width.
  const isPhone = userAgent({ headers: await headers() }).device.type === "mobile";
  const view: CalendarMode =
    requestedView === "day" || requestedView === "week" || requestedView === "month" ? requestedView : isPhone ? "day" : "week";
  const employee = one("employee");

  const anchor = parseISO(date);
  const [fromDay, toDayExclusive] =
    view === "day"
      ? [date, format(addDays(anchor, 1), "yyyy-MM-dd")]
      : view === "week"
        ? [format(startOfWeek(anchor, { weekStartsOn: 1 }), "yyyy-MM-dd"), format(addDays(endOfWeek(anchor, { weekStartsOn: 1 }), 1), "yyyy-MM-dd")]
        : [
            format(startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 }), "yyyy-MM-dd"),
            format(addDays(endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 }), 1), "yyyy-MM-dd"),
          ];
  const from = startOfLocalDay(fromDay, tz);
  const to = startOfLocalDay(toDayExclusive, tz);

  const [team, services, appointments, exceptions, hours] = await Promise.all([
    getStaffEmployees(business.id),
    getStaffServices(business.id),
    getAppointmentsBetween(business.id, from, to, { statuses: ["pending", "confirmed", "completed", "no_show"] }),
    getScheduleExceptions(business.id, from, to),
    db((tx) => tx<{ weekday: number; opens_at: string; closes_at: string }[]>`
      select weekday, opens_at, closes_at from public.business_hours where business_id = ${business.id}`),
  ]);
  const employeeFilter = team.some((t) => t.id === employee) ? employee! : null;

  return (
    <CalendarView
      key={`${view}-${date}-${employeeFilter}`}
      view={view}
      date={date}
      today={today}
      fromDay={fromDay}
      toDayExclusive={toDayExclusive}
      employeeFilter={employeeFilter}
      business={{ id: business.id, timezone: tz, currency: business.currency }}
      canCreateCustomers={isManager}
      team={team}
      services={services}
      appointments={appointments}
      exceptions={exceptions}
      hours={[...hours]}
      nowMs={requestTime()}
    />
  );
}
