import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AppointmentStatus } from "@/lib/constants";

export type MyAppointment = {
  id: string;
  status: AppointmentStatus;
  starts_at: string;
  ends_at: string;
  service_id: string;
  employee_id: string;
  business_id: string;
  service_name: string;
  price_cents: number;
  currency: string;
  customer_notes: string;
  cancellation_reason: string | null;
  business: {
    name: string;
    slug: string;
    timezone: string;
    logo_url: string | null;
    address_line: string;
    city: string;
    region: string;
    settings: { cancellation_window_hours: number; reschedule_window_hours: number } | null;
  } | null;
  employee: { full_name: string; avatar_url: string | null; color: string } | null;
};

const SELECT =
  "id, status, starts_at, ends_at, service_id, employee_id, business_id, service_name, price_cents, currency, customer_notes, cancellation_reason, business:businesses(name, slug, timezone, logo_url, address_line, city, region, settings:business_settings(cancellation_window_hours, reschedule_window_hours)), employee:employees(full_name, avatar_url, color)";

/** Appointments booked by the signed-in user, across all businesses. */
export async function getMyAppointments(scope: "upcoming" | "past" | "all", limit = 100): Promise<MyAppointment[]> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  let query = supabase.rpc("my_appointments").select(SELECT);
  if (scope === "upcoming") {
    query = query.in("status", ["pending", "confirmed"]).gte("starts_at", now).order("starts_at", { ascending: true });
  } else if (scope === "past") {
    query = query.or(`starts_at.lt.${now},status.in.(cancelled,completed,no_show)`).order("starts_at", { ascending: false });
  } else {
    query = query.order("starts_at", { ascending: false });
  }
  const { data, error } = await query.limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as MyAppointment[];
}
