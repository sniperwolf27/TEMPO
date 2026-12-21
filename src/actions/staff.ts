"use server";

import { db } from "@/lib/auth";
import type { AppointmentStatus } from "@/lib/constants";

/** Read-only lookups used by dashboard client components. RLS limits them to the caller's businesses. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type HistoryEntry = {
  id: number;
  from_status: AppointmentStatus | null;
  to_status: AppointmentStatus;
  note: string | null;
  created_at: string;
  actor: { full_name: string } | null;
};

export async function getAppointmentHistory(appointmentId: string): Promise<HistoryEntry[]> {
  if (!UUID.test(appointmentId)) return [];
  const rows = await db((tx) => tx<HistoryEntry[]>`
    select h.id, h.from_status, h.to_status, h.note, h.created_at,
           (select json_build_object('full_name', p.full_name) from public.profiles p where p.id = h.changed_by) as actor
    from public.appointment_status_history h
    where h.appointment_id = ${appointmentId}
    order by h.created_at desc, h.id desc`);
  return [...rows];
}

export type CustomerVisit = {
  id: string;
  starts_at: string;
  status: AppointmentStatus;
  service_name: string;
  price_cents: number;
  currency: string;
  employee: { full_name: string } | null;
};

export async function getCustomerAppointments(customerId: string): Promise<CustomerVisit[]> {
  if (!UUID.test(customerId)) return [];
  const rows = await db((tx) => tx<CustomerVisit[]>`
    select a.id, a.starts_at, a.status, a.service_name, a.price_cents, a.currency,
           (select json_build_object('full_name', e.full_name) from public.employees e where e.id = a.employee_id) as employee
    from public.appointments a
    where a.customer_id = ${customerId}
    order by a.starts_at desc
    limit 50`);
  return [...rows];
}

export type CustomerOption = { id: string; full_name: string; email: string | null; phone: string | null };

export async function searchCustomers(businessId: string, query: string): Promise<CustomerOption[]> {
  if (!UUID.test(businessId)) return [];
  const term = query.trim().slice(0, 80);
  const pattern = term ? `%${term.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
  const rows = await db((tx) => tx<CustomerOption[]>`
    select id, full_name, email, phone
    from public.customers
    where business_id = ${businessId}
      and (${pattern}::text is null or full_name ilike ${pattern} or email ilike ${pattern} or phone ilike ${pattern})
    order by full_name
    limit 8`);
  return [...rows];
}
