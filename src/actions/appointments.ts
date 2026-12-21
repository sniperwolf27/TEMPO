"use server";

import { refresh } from "next/cache";
import { z } from "@/lib/validation/zod";
import { assertMember, db, getCurrentProfile } from "@/lib/auth";
import { attempt, fail, type ActionResult } from "@/lib/errors";
import { APPOINTMENT_STATUSES, type AppointmentStatus } from "@/lib/constants";

const bookSchema = z.object({
  businessId: z.uuid(),
  serviceId: z.uuid(),
  employeeId: z.uuid().nullable(),
  startsAt: z.iso.datetime({ offset: true }),
  notes: z.string().trim().max(1000).optional().default(""),
});

export type BookedAppointment = {
  id: string;
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  employeeName: string;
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
        select public.book_appointment(${d.businessId}, ${d.serviceId}, ${d.startsAt}::timestamptz, ${d.employeeId}::uuid, ${d.notes}) as id`;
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
                                                ${d.startsAt}::timestamptz, ${d.notes}) as id`),
  );
  if (!result.ok) return result.result;
  refresh();
  return { ok: true, data: { id: result.value[0].id }, message: "Cita creada." };
}
