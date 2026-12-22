import "server-only";
import { addDays, differenceInCalendarDays, parseISO } from "date-fns";
import { db } from "@/lib/auth";
import { format, startOfLocalDay, todayInZone } from "@/lib/format";
import type { AppointmentStatus } from "@/lib/constants";
import type { Tables } from "@/lib/database.types";

// -----------------------------------------------------------------------------
// Date ranges (always computed in the business time zone)
// -----------------------------------------------------------------------------
export const RANGE_PRESETS = [
  { value: "7d", label: "7 días", days: 7 },
  { value: "30d", label: "30 días", days: 30 },
  { value: "90d", label: "90 días", days: 90 },
  { value: "365d", label: "12 meses", days: 365 },
] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number]["value"] | "custom";

export type DateRange = {
  preset: RangePreset;
  /** Inclusive local start day (yyyy-MM-dd). */
  fromDay: string;
  /** Inclusive local end day (yyyy-MM-dd). */
  toDay: string;
  from: Date;
  to: Date;
  days: number;
  previous: { from: Date; to: Date };
};

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Resolve `?range=30d` or `?from=…&to=…` into UTC bounds for the business time zone. */
export function resolveRange(
  params: { range?: string | string[]; from?: string | string[]; to?: string | string[] },
  tz: string,
  fallback: RangePreset = "30d",
): DateRange {
  const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  const today = todayInZone(tz);
  const rangeParam = one(params.range);
  const fromParam = one(params.from);
  const toParam = one(params.to);

  let preset: RangePreset = (RANGE_PRESETS.some((p) => p.value === rangeParam) ? rangeParam : fallback) as RangePreset;
  let fromDay: string;
  let toDay = today;

  if (fromParam && toParam && DAY_RE.test(fromParam) && DAY_RE.test(toParam) && fromParam <= toParam) {
    const span = differenceInCalendarDays(parseISO(toParam), parseISO(fromParam)) + 1;
    if (span <= 731) {
      preset = "custom";
      fromDay = fromParam;
      toDay = toParam;
    }
  }
  if (preset !== "custom") {
    const days = RANGE_PRESETS.find((p) => p.value === preset)!.days;
    fromDay = format(addDays(parseISO(today), -(days - 1)), "yyyy-MM-dd");
  }
  const days = differenceInCalendarDays(parseISO(toDay), parseISO(fromDay!)) + 1;
  const from = startOfLocalDay(fromDay!, tz);
  const to = startOfLocalDay(format(addDays(parseISO(toDay), 1), "yyyy-MM-dd"), tz);
  const prevFromDay = format(addDays(parseISO(fromDay!), -days), "yyyy-MM-dd");
  return {
    preset,
    fromDay: fromDay!,
    toDay,
    from,
    to,
    days,
    previous: { from: startOfLocalDay(prevFromDay, tz), to: from },
  };
}

// -----------------------------------------------------------------------------
// Analytics
// -----------------------------------------------------------------------------
export type BusinessAnalytics = {
  totals: {
    appointments: number;
    pending: number;
    confirmed: number;
    completed: number;
    cancelled: number;
    no_show: number;
    revenue_cents: number;
    projected_cents: number;
    customers: number;
    booked_minutes: number;
  };
  new_customers: number;
  daily: { day: string; appointments: number; completed: number; cancelled: number; revenue_cents: number }[];
  services: { id: string; name: string; appointments: number; revenue_cents: number }[];
  employees: {
    id: string;
    name: string;
    color: string;
    appointments: number;
    completed: number;
    no_shows: number;
    revenue_cents: number;
    booked_minutes: number;
  }[];
  weekdays: { weekday: number; appointments: number }[];
  hours: { hour: number; appointments: number }[];
};

export async function getBusinessAnalytics(businessId: string, from: Date, to: Date) {
  const [row] = await db((tx) => tx<{ data: BusinessAnalytics }[]>`
    select public.business_analytics(${businessId}, ${from.toISOString()}, ${to.toISOString()}) as data`);
  return row.data;
}

/** Relative change between two values, or null when there's no baseline. */
export function change(current: number, previous: number) {
  if (!previous) return current ? null : 0;
  return (current - previous) / previous;
}

// -----------------------------------------------------------------------------
// Appointments
// -----------------------------------------------------------------------------
export type StaffAppointment = {
  id: string;
  status: AppointmentStatus;
  starts_at: string;
  ends_at: string;
  service_id: string;
  employee_id: string;
  customer_id: string;
  service_name: string;
  price_cents: number;
  currency: string;
  customer_notes: string;
  cancellation_reason: string | null;
  created_at: string;
  /** Customer agreed that the business may move it. */
  is_flexible: boolean;
  customer: { id: string; full_name: string; email: string | null; phone: string | null } | null;
  employee: { id: string; full_name: string; color: string; avatar_url: string | null } | null;
};

/** Columns for StaffAppointment rows; use with `from public.appointments a`. */
export const STAFF_APPOINTMENT_COLUMNS = `
  a.id, a.status, a.starts_at, a.ends_at, a.service_id, a.employee_id, a.customer_id, a.service_name,
  a.price_cents, a.currency, a.customer_notes, a.cancellation_reason, a.created_at, a.is_flexible,
  (select json_build_object('id', c.id, 'full_name', c.full_name, 'email', c.email, 'phone', c.phone)
     from public.customers c where c.id = a.customer_id) as customer,
  (select json_build_object('id', e.id, 'full_name', e.full_name, 'color', e.color, 'avatar_url', e.avatar_url)
     from public.employees e where e.id = a.employee_id) as employee`;

export async function getAppointmentsBetween(
  businessId: string,
  from: Date,
  to: Date,
  opts: { employeeId?: string; statuses?: AppointmentStatus[]; limit?: number } = {},
): Promise<StaffAppointment[]> {
  const rows = await db((tx) => tx<StaffAppointment[]>`
    select ${tx.unsafe(STAFF_APPOINTMENT_COLUMNS)}
    from public.appointments a
    where a.business_id = ${businessId}
      and a.starts_at < ${to.toISOString()} and a.ends_at > ${from.toISOString()}
      ${opts.employeeId ? tx`and a.employee_id = ${opts.employeeId}` : tx``}
      ${opts.statuses?.length ? tx`and a.status = any(${opts.statuses}::public.appointment_status[])` : tx``}
    order by a.starts_at
    ${opts.limit ? tx`limit ${opts.limit}` : tx``}`);
  return [...rows];
}

export type StatusHistoryEntry = {
  id: string;
  from_status: AppointmentStatus | null;
  to_status: AppointmentStatus;
  note: string | null;
  created_at: string;
  actor: { full_name: string } | null;
};

// -----------------------------------------------------------------------------
// Catalog (staff view: includes inactive records)
// -----------------------------------------------------------------------------
export type StaffService = Tables<"services"> & { employee_ids: string[] };
export type StaffEmployee = Tables<"employees"> & {
  service_ids: string[];
  schedules: Pick<Tables<"employee_schedules">, "weekday" | "start_time" | "end_time" | "break_start" | "break_end">[];
};

export async function getStaffServices(businessId: string): Promise<StaffService[]> {
  const rows = await db((tx) => tx<StaffService[]>`
    select s.*, coalesce((select array_agg(es.employee_id) from public.employee_services es where es.service_id = s.id), '{}') as employee_ids
    from public.services s
    where s.business_id = ${businessId}
    order by s.sort_order, s.name`);
  return [...rows];
}

export async function getStaffEmployees(businessId: string): Promise<StaffEmployee[]> {
  const rows = await db((tx) => tx<StaffEmployee[]>`
    select e.*,
           coalesce((select array_agg(es.service_id) from public.employee_services es where es.employee_id = e.id), '{}') as service_ids,
           coalesce((select json_agg(json_build_object('weekday', sc.weekday, 'start_time', sc.start_time, 'end_time', sc.end_time,
                                                       'break_start', sc.break_start, 'break_end', sc.break_end) order by sc.weekday)
                       from public.employee_schedules sc where sc.employee_id = e.id), '[]') as schedules
    from public.employees e
    where e.business_id = ${businessId}
    order by e.sort_order, e.full_name`);
  return [...rows];
}

export type ScheduleException = Tables<"schedule_exceptions">;

export async function getScheduleExceptions(businessId: string, from: Date, to?: Date): Promise<ScheduleException[]> {
  const rows = await db((tx) => tx<ScheduleException[]>`
    select * from public.schedule_exceptions
    where business_id = ${businessId} and ends_at > ${from.toISOString()}
      ${to ? tx`and starts_at < ${to.toISOString()}` : tx``}
    order by starts_at`);
  return [...rows];
}

export type BusinessCustomer = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  notes: string;
  user_id: string | null;
  created_at: string;
  appointments: number;
  completed: number;
  no_shows: number;
  last_visit: string | null;
  next_visit: string | null;
  lifetime_cents: number;
};

export async function getBusinessCustomers(businessId: string): Promise<BusinessCustomer[]> {
  const rows = await db((tx) => tx<BusinessCustomer[]>`select * from public.business_customers(${businessId})`);
  return [...rows];
}
