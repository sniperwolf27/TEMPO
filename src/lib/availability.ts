"use server";

import { db } from "@/lib/auth";

/**
 * Live availability, computed by the scheduling functions in Postgres.
 * Exposed as server actions so client components can call them directly.
 */

export type Slot = { start: string; end: string; employeeIds: string[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function check(ok: boolean) {
  if (!ok) throw new Error("Solicitud no válida.");
}

/** Open start times for a business-local date, grouped by start time. */
export async function fetchSlots(params: {
  businessId: string;
  serviceId: string;
  date: string;
  employeeId?: string | null;
  staff?: boolean;
  excludeAppointmentId?: string;
}): Promise<Slot[]> {
  const { businessId, serviceId, date, staff } = params;
  const employeeId = params.employeeId || null;
  const exclude = params.excludeAppointmentId || null;
  check(UUID.test(businessId) && UUID.test(serviceId) && DAY.test(date));
  check((!employeeId || UUID.test(employeeId)) && (!exclude || UUID.test(exclude)));

  const rows = await db((tx) =>
    staff
      ? tx<{ slot_start: string; slot_end: string; employee_id: string }[]>`
          select slot_start, slot_end, employee_id
          from public.get_business_slots(${businessId}, ${serviceId}, ${date}::date, ${employeeId}::uuid, ${exclude}::uuid)`
      : tx<{ slot_start: string; slot_end: string; employee_id: string }[]>`
          select slot_start, slot_end, employee_id
          from public.get_available_slots(${businessId}, ${serviceId}, ${date}::date, ${employeeId}::uuid)`,
  );

  const byStart = new Map<string, Slot>();
  for (const row of rows) {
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
  const employeeId = params.employeeId || null;
  check(UUID.test(params.businessId) && UUID.test(params.serviceId) && DAY.test(params.from) && (!employeeId || UUID.test(employeeId)));
  const days = Math.max(1, Math.min(92, Math.trunc(Number(params.days)) || 1));
  const rows = await db((tx) => tx<{ day: string; slots: number }[]>`
    select day, slots
    from public.get_available_days(${params.businessId}, ${params.serviceId}, ${params.from}::date, ${days}, ${employeeId}::uuid)`);
  return Object.fromEntries(rows.map((d) => [d.day, d.slots]));
}
