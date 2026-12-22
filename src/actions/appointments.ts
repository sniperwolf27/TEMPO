"use server";

import { refresh } from "next/cache";
import { z } from "@/lib/validation/zod";
import { assertMember, db, getCurrentProfile } from "@/lib/auth";
import { asSystem, asUser } from "@/lib/db";
import { emailConfigured, emailLayout, sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { attempt, fail, type ActionResult } from "@/lib/errors";
import { capitalize, formatInZone } from "@/lib/format";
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
  const { id, appt } = result.value;
  return {
    ok: true,
    data: {
      id,
      status: appt?.status ?? "pending",
      startsAt: appt?.starts_at ?? d.startsAt,
      endsAt: appt?.ends_at ?? d.startsAt,
      employeeName: appt?.employee_name ?? "",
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

  if (d.email && emailConfigured()) {
    const when = capitalize(formatInZone(info.starts_at, info.timezone, "EEEE d 'de' MMMM 'a las' h:mm a"));
    sendEmail({
      to: d.email,
      subject: `Tu cita en ${info.business_name}`,
      replyTo: info.business_email ?? undefined,
      text: `${info.service_name} — ${when}.\nGestiona tu cita (cambiar o cancelar): ${manageUrl}`,
      html: emailLayout({
        title: info.status === "pending" ? "Recibimos tu solicitud" : "Tu cita está confirmada",
        body: `${info.service_name} en ${info.business_name}: ${when}${info.employee_name ? ` con ${info.employee_name}` : ""}.`,
        cta: "Ver o cambiar mi cita",
        href: manageUrl,
        note: "Guarda este correo: el enlace es la forma de gestionar tu cita sin cuenta.",
      }),
    }).catch((error) => console.error("[booking] confirmation email failed", error));
  }

  return {
    ok: true,
    data: {
      id: appointment_id,
      status: info.status,
      startsAt: info.starts_at,
      endsAt: info.ends_at,
      employeeName: info.employee_name ?? "",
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
  refresh();
  return { ok: true, message: "Cita reprogramada." };
}

/** Email customers without an account when the business moves their booking. */
async function emailMovedBooking(appointmentId: string) {
  if (!emailConfigured()) return;
  const [row] = await asSystem((tx) => tx<{ email: string | null; user_id: string | null; starts_at: string; service_name: string;
                                             business_name: string; business_email: string | null; slug: string; timezone: string;
                                             employee_name: string | null }[]>`
    select c.email, c.user_id, a.starts_at, a.service_name, b.name as business_name, b.email as business_email, b.slug, b.timezone,
           (select e.full_name from public.employees e where e.id = a.employee_id) as employee_name
    from public.appointments a
    join public.customers c on c.id = a.customer_id
    join public.businesses b on b.id = a.business_id
    where a.id = ${appointmentId}`);
  if (!row?.email || row.user_id) return;
  const when = capitalize(formatInZone(row.starts_at, row.timezone, "EEEE d 'de' MMMM 'a las' h:mm a"));
  await sendEmail({
    to: row.email,
    subject: `Tu cita en ${row.business_name} cambió de hora`,
    replyTo: row.business_email ?? undefined,
    text: `${row.business_name} movió tu cita de ${row.service_name} al ${when}. Usa el enlace de tu reserva si necesitas cambiarla.`,
    html: emailLayout({
      title: "Tu cita cambió de hora",
      body: `${row.business_name} movió tu cita de ${row.service_name} al ${when}${row.employee_name ? ` con ${row.employee_name}` : ""}.`,
      cta: `Ver ${row.business_name}`,
      href: `${env.siteUrl}/b/${row.slug}`,
      note: "Marcaste tu reserva como flexible, por eso el negocio pudo moverla. Usa el enlace de tu reserva si necesitas cambiarla.",
    }),
  }).catch((error) => console.error("[booking] move email failed", error));
}

const idSchema = z.uuid();

/** Cancel as the customer (policy window enforced in SQL) or as business staff. */
export async function cancelAppointment(appointmentId: string, reason?: string): Promise<ActionResult> {
  if (!idSchema.safeParse(appointmentId).success) return fail("Cita no válida.");
  if (!(await getCurrentProfile())) return fail("Inicia sesión para continuar.");
  const why = reason?.trim().slice(0, 500) || null;
  const result = await attempt(() => db((tx) => tx`select public.cancel_appointment(${appointmentId}, ${why})`));
  if (!result.ok) return result.result;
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
  void emailMovedBooking(d.id);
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
  refresh();
  return { ok: true, data: { id: result.value[0].id }, message: "Cita creada." };
}
