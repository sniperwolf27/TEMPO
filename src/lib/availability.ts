"use client";

import { createClient } from "@/lib/supabase/client";

export type Slot = { start: string; end: string; employeeIds: string[] };

/** Live availability for a business-local date, grouped by start time. */
export async function fetchSlots(params: {
  businessId: string;
  serviceId: string;
  date: string;
  employeeId?: string | null;
  staff?: boolean;
  excludeAppointmentId?: string;
}): Promise<Slot[]> {
  const supabase = createClient();
  const { data, error } = params.staff
    ? await supabase.rpc("get_business_slots", {
        p_business_id: params.businessId,
        p_service_id: params.serviceId,
        p_date: params.date,
        p_employee_id: params.employeeId ?? undefined,
        p_exclude_appointment: params.excludeAppointmentId,
      })
    : await supabase.rpc("get_available_slots", {
        p_business_id: params.businessId,
        p_service_id: params.serviceId,
        p_date: params.date,
        p_employee_id: params.employeeId ?? undefined,
      });
  if (error) throw new Error(error.message);
  const byStart = new Map<string, Slot>();
  for (const row of data ?? []) {
    const key = new Date(row.slot_start).toISOString();
    const existing = byStart.get(key);
    if (existing) existing.employeeIds.push(row.employee_id);
    else byStart.set(key, { start: key, end: new Date(row.slot_end).toISOString(), employeeIds: [row.employee_id] });
  }
  return [...byStart.values()].sort((a, b) => a.start.localeCompare(b.start));
}

/** Number of open slots for each day in a range (yyyy-MM-dd → count). */
export async function fetchAvailableDays(params: {
  businessId: string;
  serviceId: string;
  from: string;
  days: number;
  employeeId?: string | null;
}): Promise<Record<string, number>> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_available_days", {
    p_business_id: params.businessId,
    p_service_id: params.serviceId,
    p_from: params.from,
    p_days: Math.max(1, Math.min(92, params.days)),
    p_employee_id: params.employeeId ?? undefined,
  });
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((d) => [d.day, d.slots]));
}
