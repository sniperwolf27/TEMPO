"use server";

import { refresh } from "next/cache";
import { z } from "@/lib/validation/zod";
import { assertMember, db, getCurrentProfile } from "@/lib/auth";
import { asUser } from "@/lib/db";
import { calendarFileUrl } from "@/lib/calendar-link";
import { sendEmailsSoon } from "@/lib/send-soon";
import { env } from "@/lib/env";
import { attempt, fail, type ActionResult } from "@/lib/errors";
import { APPOINTMENT_STATUSES, type AppointmentStatus } from "@/lib/constants";

const bookSchema = z.object({
  businessId: z.uuid(),
  serviceId: z.uuid(),
  employeeId: z.uuid().nullable(),
  startsAt: z.iso.datetime({ offset: true }),
  notes: z.string().trim().max(1000).optional().default(""),
  flexible: z.boolean().optional().default(false),
});

export type BookedAppointment = {
  id: string;
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  employeeName: string;
  /** Guests only: the private link to view, change or cancel the booking. */
  manageUrl?: string;
  /** Signed link to the appointment's .ics file (opens Calendar on iPhone). */
  calendarUrl: string;
};


/** Customer booking. Availability is re-validated inside the database. */
export async function bookAppointment(input: z.input<typeof bookSchema>): Promise<ActionResult<BookedAppointment>> {
  const parsed = bookSchema.safeParse(input);
  if (!parsed.success) return fail("Algunos datos de la reserva no son válidos. Empieza de nuevo.");
  const profile = await getCurrentProfile();
  if (!profile) return fail("Inicia sesión para confirmar tu reserva.", undefined, "auth_required");
  if (!profile.is_active) return fail("Tu cuenta no está activa.");

  const d = parsed.data;
  const result = await attempt(() =>
    db(async (tx) => {
      const [{ id }] = await tx<{ id: string }[]>`
        select public.book_appointment(${d.businessId}, ${d.serviceId}, ${d.startsAt}::timestamptz, ${d.employeeId}::uuid,
                                       ${d.notes}, ${d.flexible}) as id`;
      const [appt] = await tx<{ status: AppointmentStatus; starts_at: string; ends_at: string; employee_name: string | null }[]>`
        select a.status, a.starts_at, a.ends_at, (select e.full_name from public.employees e where e.id = a.employee_id) as employee_name
        from public.appointments a where a.id = ${id}`;
      return { id, appt };
    }),
  );
  if (!result.ok) return result.result;
  sendEmailsSoon();
  const { id, appt } = result.value;
  return {
    ok: true,
    data: {
      id,
      status: appt?.status ?? "pending",
      startsAt: appt?.starts_at ?? d.startsAt,
      endsAt: appt?.ends_at ?? d.startsAt,
      employeeName: appt?.employee_name ?? "",
      calendarUrl: calendarFileUrl(id),
    },
  };
}

const guestSchema = bookSchema.extend({
  fullName: z.string().trim().min(2, "Escribe tu nombre").max(120),
  phone: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v.replace(/\D/g, "").length >= 7, "Escribe un teléfono válido"),
  email: z.email("Introduce un correo válido").trim().toLowerCase().optional().or(z.literal("")),
});

/** Booking without an account: name + phone, optional email. */
export async function bookAppointmentAsGuest(input: z.input<typeof guestSchema>): Promise<ActionResult<BookedAppointment>> {
  const parsed = guestSchema.safeParse(input);
  if (!parsed.success) return fail("Revisa los datos marcados.", z.flattenError(parsed.error).fieldErrors);
  const d = parsed.data;
  const result = await attempt(() =>
    asUser(null, async (tx) => {
      const [booked] = await tx<{ appointment_id: string; manage_token: string }[]>`
        select * from public.book_appointment_guest(${d.businessId}, ${d.serviceId}, ${d.startsAt}::timestamptz,
          ${d.employeeId}::uuid, ${d.notes}, ${d.flexible}, ${d.fullName}, ${d.phone}, ${d.email || null})`;
      const [info] = await tx<{ status: AppointmentStatus; starts_at: string; ends_at: string; employee_name: string | null;
                                 business_name: string; business_email: string | null; timezone: string; service_name: string }[]>`
        select (j ->> 'status')::public.appointment_status as status, j ->> 'starts_at' as starts_at, j ->> 'ends_at' as ends_at,
               j ->> 'employee_name' as employee_name, j -> 'business' ->> 'name' as business_name,
               j -> 'business' ->> 'timezone' as timezone, j ->> 'service_name' as service_name,
               (select b.email from public.businesses b where b.id = (j -> 'business' ->> 'id')::uuid) as business_email
        from public.guest_appointment(${booked.manage_token}) j`;
      return { ...booked, info };
    }),
  );
  if (!result.ok) return result.result;
  const { appointment_id, manage_token, info } = result.value;
  // Always the configured site URL: a request's Host header can be forged, and this link is emailed.
  const manageUrl = `${env.siteUrl}/cita/${manage_token}`;

  sendEmailsSoon();

  return {
    ok: true,
    data: {
      id: appointment_id,
      status: info.status,
      startsAt: info.starts_at,
      endsAt: info.ends_at,
      employeeName: info.employee_name ?? "",
      calendarUrl: calendarFileUrl(appointment_id),
      manageUrl,
    },
  };
}

const tokenSchema = z.string().regex(/^[0-9a-f]{48}$/);

export async function guestCancelAppointment(token: string, reason?: string): Promise<ActionResult> {
  if (!tokenSchema.safeParse(token).success) return fail("El enlace no es válido.");
  const why = reason?.trim().slice(0, 500) || null;
  const result = await attempt(() => asUser(null, (tx) => tx`select public.guest_cancel_appointment(${token}, ${why})`));
  if (!result.ok) return result.result;
  sendEmailsSoon();
  refresh();
  return { ok: true, message: "Cita cancelada." };
}

export async function guestRescheduleAppointment(token: string, startsAt: string): Promise<ActionResult> {
  if (!tokenSchema.safeParse(token).success || !z.iso.datetime({ offset: true }).safeParse(startsAt).success) {
    return fail("Solicitud de cambio no válida.");
  }
  const result = await attempt(() =>
    asUser(null, (tx) => tx`select public.guest_reschedule_appointment(${token}, ${startsAt}::timestamptz)`),
  );
  if (!result.ok) return result.result;
  sendEmailsSoon();
  refresh();
  return { ok: true, message: "Cita reprogramada." };
}

const idSchema = z.uuid();

export async function cancelAppointment(appointmentId: string, reason?: string): Promise<ActionResult> {
  if (!idSchema.safeParse(appointmentId).success) return fail("Cita no válida.");
  if (!(await getCurrentProfile())) return fail("Inicia sesión para continuar.");
  const why = reason?.trim().slice(0, 500) || null;
  const result = await attempt(() => db((tx) => tx`select public.cancel_appointment(${appointmentId}, ${why})`));
  if (!result.ok) return result.result;
  sendEmailsSoon();
  refresh();
  return { ok: true, message: "Cita cancelada." };
}

export async function rescheduleAppointment(
  appointmentId: string,
  startsAt: string,
  employeeId?: string | null,
): Promise<ActionResult> {
  const parsed = z
    .object({ id: z.uuid(), startsAt: z.iso.datetime({ offset: true }), employeeId: z.uuid().nullish() })
    .safeParse({ id: appointmentId, startsAt, employeeId });
  if (!parsed.success) return fail("Solicitud de cambio no válida.");
  if (!(await getCurrentProfile())) return fail("Inicia sesión para continuar.");
  const d = parsed.data;
  const result = await attempt(() =>
    db((tx) => tx`select public.reschedule_appointment(${d.id}, ${d.startsAt}::timestamptz, ${d.employeeId ?? null}::uuid)`),
  );
  if (!result.ok) return result.result;
  sendEmailsSoon();
  refresh();
  return { ok: true, message: "Cita reprogramada." };
}

/** Business staff status workflow (pending → confirmed → completed / no-show …). */
export async function setAppointmentStatus(
  appointmentId: string,
  status: AppointmentStatus,
  note?: string,
): Promise<ActionResult> {
  if (!idSchema.safeParse(appointmentId).success || !APPOINTMENT_STATUSES.includes(status)) {
    return fail("Solicitud no válida.");
  }
  const why = note?.trim().slice(0, 500) || null;
  const result = await attempt(() =>
    db((tx) => tx`select public.set_appointment_status(${appointmentId}, ${status}::public.appointment_status, ${why})`),
  );
  if (!result.ok) return result.result;
  sendEmailsSoon();
  refresh();
  return { ok: true, message: "Estado actualizado." };
}

const manualSchema = z.object({
  businessId: z.uuid(),
  customerId: z.uuid(),
  serviceId: z.uuid(),
  employeeId: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }),
  notes: z.string().trim().max(1000).optional().default(""),
  flexible: z.boolean().optional().default(false),
});

/** Business staff create a booking for a customer (phone, walk-in). */
export async function createBusinessAppointment(input: z.input<typeof manualSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = manualSchema.safeParse(input);
  if (!parsed.success) return fail("Completa todos los datos de la reserva.");
  if (!(await assertMember(parsed.data.businessId))) return fail("No tienes acceso a este negocio.");
  const d = parsed.data;
  const result = await attempt(() =>
    db((tx) => tx<{ id: string }[]>`
      select public.create_business_appointment(${d.businessId}, ${d.customerId}, ${d.serviceId}, ${d.employeeId},
                                                ${d.startsAt}::timestamptz, ${d.notes}, ${d.flexible}) as id`),
  );
  if (!result.ok) return result.result;
  sendEmailsSoon();
  refresh();
  return { ok: true, data: { id: result.value[0].id }, message: "Cita creada." };
}
