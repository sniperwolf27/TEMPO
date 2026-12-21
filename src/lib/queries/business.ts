import "server-only";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { startOfLocalDay, todayInZone } from "@/lib/format";
import type { AppointmentStatus } from "@/lib/constants";
import type { Tables } from "@/lib/supabase/database.types";

// -----------------------------------------------------------------------------
// Date ranges (always computed in the business time zone)
// -----------------------------------------------------------------------------
export const RANGE_PRESETS = [
  { value: "7d", label: "7 days", days: 7 },
  { value: "30d", label: "30 days", days: 30 },
  { value: "90d", label: "90 days", days: 90 },
  { value: "365d", label: "12 months", days: 365 },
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
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("business_analytics", {
    p_business_id: businessId,
    p_from: from.toISOString(),
    p_to: to.toISOString(),
  });
  if (error) throw new Error(error.message);
  return data as unknown as BusinessAnalytics;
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
  customer: { id: string; full_name: string; email: string | null; phone: string | null } | null;
  employee: { id: string; full_name: string; color: string; avatar_url: string | null } | null;
};

export const STAFF_APPOINTMENT_SELECT =
  "id, status, starts_at, ends_at, service_id, employee_id, customer_id, service_name, price_cents, currency, customer_notes, cancellation_reason, created_at, customer:customers(id, full_name, email, phone), employee:employees(id, full_name, color, avatar_url)";

export async function getAppointmentsBetween(
  businessId: string,
  from: Date,
  to: Date,
  opts: { employeeId?: string; statuses?: AppointmentStatus[]; limit?: number } = {},
): Promise<StaffAppointment[]> {
  const supabase = await createClient();
  let query = supabase
    .from("appointments")
    .select(STAFF_APPOINTMENT_SELECT)
    .eq("business_id", businessId)
    .lt("starts_at", to.toISOString())
    .gt("ends_at", from.toISOString())
    .order("starts_at");
  if (opts.employeeId) query = query.eq("employee_id", opts.employeeId);
  if (opts.statuses?.length) query = query.in("status", opts.statuses);
  if (opts.limit) query = query.limit(opts.limit);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as StaffAppointment[];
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
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .select("*, employee_services(employee_id)")
    .eq("business_id", businessId)
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map(({ employee_services, ...s }) => ({
    ...s,
    employee_ids: employee_services.map((e) => e.employee_id),
  }));
}

export async function getStaffEmployees(businessId: string): Promise<StaffEmployee[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("*, employee_services(service_id), employee_schedules(weekday, start_time, end_time, break_start, break_end)")
    .eq("business_id", businessId)
    .order("sort_order")
    .order("full_name");
  if (error) throw new Error(error.message);
  return (data ?? []).map(({ employee_services, employee_schedules, ...e }) => ({
    ...e,
    service_ids: employee_services.map((s) => s.service_id),
    schedules: employee_schedules,
  }));
}

export type ScheduleException = Tables<"schedule_exceptions">;

export async function getScheduleExceptions(businessId: string, from: Date, to?: Date): Promise<ScheduleException[]> {
  const supabase = await createClient();
  let q = supabase
    .from("schedule_exceptions")
    .select("*")
    .eq("business_id", businessId)
    .gt("ends_at", from.toISOString())
    .order("starts_at");
  if (to) q = q.lt("starts_at", to.toISOString());
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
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
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("business_customers", { p_business_id: businessId });
  if (error) throw new Error(error.message);
  return (data ?? []) as BusinessCustomer[];
}
