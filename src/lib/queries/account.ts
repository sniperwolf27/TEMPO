import "server-only";
import { calendarFileUrl } from "@/lib/calendar-link";
import { db } from "@/lib/auth";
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
  is_flexible: boolean;
  /** Signed link to this appointment's .ics file. */
  calendar_url: string;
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

/** Appointments booked by the signed-in user, across all businesses. */
export async function getMyAppointments(scope: "upcoming" | "past" | "all", limit = 100): Promise<MyAppointment[]> {
  const rows = await db((tx) => tx<MyAppointment[]>`
    select a.id, a.status, a.starts_at, a.ends_at, a.service_id, a.employee_id, a.business_id, a.service_name,
           a.price_cents, a.currency, a.customer_notes, a.cancellation_reason, a.is_flexible,
           (select json_build_object(
                     'name', b.name, 'slug', b.slug, 'timezone', b.timezone, 'logo_url', b.logo_url,
                     'address_line', b.address_line, 'city', b.city, 'region', b.region,
                     'settings', (select json_build_object('cancellation_window_hours', s.cancellation_window_hours,
                                                          'reschedule_window_hours', s.reschedule_window_hours)
                                    from public.business_settings s where s.business_id = b.id))
              from public.businesses b where b.id = a.business_id) as business,
           (select json_build_object('full_name', e.full_name, 'avatar_url', e.avatar_url, 'color', e.color)
              from public.employees e where e.id = a.employee_id) as employee
    from public.my_appointments() a
    where case ${scope}
            when 'upcoming' then a.status in ('pending', 'confirmed') and a.starts_at >= now()
            when 'past' then a.starts_at < now() or a.status in ('cancelled', 'completed', 'no_show')
            else true end
    order by case when ${scope} = 'upcoming' then a.starts_at end asc,
             a.starts_at desc
    limit ${limit}`);
  return rows.map((r) => ({ ...r, calendar_url: calendarFileUrl(r.id) }));
}
