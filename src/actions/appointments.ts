"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { assertMember, getCurrentProfile } from "@/lib/auth";
import { dbFail, fail, type ActionResult } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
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
  if (!parsed.success) return fail("Some booking details are invalid. Please start again.");
  const profile = await getCurrentProfile();
  if (!profile) return fail("Please sign in to confirm your booking.", undefined, "auth_required");
  if (!profile.is_active) return fail("Your account is not active.");

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("book_appointment", {
    p_business_id: parsed.data.businessId,
    p_service_id: parsed.data.serviceId,
    p_starts_at: parsed.data.startsAt,
    p_employee_id: parsed.data.employeeId ?? undefined,
    p_notes: parsed.data.notes,
  });
  if (error) return dbFail(error);

  const { data: appt } = await supabase
    .from("appointments")
    .select("id, status, starts_at, ends_at, employee:employees(full_name)")
    .eq("id", id)
    .single();

  return {
    ok: true,
    data: {
      id,
      status: appt?.status ?? "pending",
      startsAt: appt?.starts_at ?? parsed.data.startsAt,
      endsAt: appt?.ends_at ?? parsed.data.startsAt,
      employeeName: (appt?.employee as { full_name: string } | null)?.full_name ?? "",
    },
  };
}

const idSchema = z.uuid();

/** Cancel as the customer (policy window enforced in SQL) or as business staff. */
export async function cancelAppointment(appointmentId: string, reason?: string): Promise<ActionResult> {
  if (!idSchema.safeParse(appointmentId).success) return fail("Invalid appointment.");
  if (!(await getCurrentProfile())) return fail("Please sign in.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_appointment", {
    p_appointment_id: appointmentId,
    p_reason: reason?.trim().slice(0, 500) || undefined,
  });
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Appointment cancelled." };
}

export async function rescheduleAppointment(
  appointmentId: string,
  startsAt: string,
  employeeId?: string | null,
): Promise<ActionResult> {
  const parsed = z
    .object({ id: z.uuid(), startsAt: z.iso.datetime({ offset: true }), employeeId: z.uuid().nullish() })
    .safeParse({ id: appointmentId, startsAt, employeeId });
  if (!parsed.success) return fail("Invalid reschedule request.");
  if (!(await getCurrentProfile())) return fail("Please sign in.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("reschedule_appointment", {
    p_appointment_id: parsed.data.id,
    p_starts_at: parsed.data.startsAt,
    p_employee_id: parsed.data.employeeId ?? undefined,
  });
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Appointment rescheduled." };
}

/** Business staff status workflow (pending → confirmed → completed / no-show …). */
export async function setAppointmentStatus(
  appointmentId: string,
  status: AppointmentStatus,
  note?: string,
): Promise<ActionResult> {
  if (!idSchema.safeParse(appointmentId).success || !APPOINTMENT_STATUSES.includes(status)) {
    return fail("Invalid request.");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_appointment_status", {
    p_appointment_id: appointmentId,
    p_status: status,
    p_note: note?.trim().slice(0, 500) || undefined,
  });
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Status updated." };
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
  if (!parsed.success) return fail("Please complete all booking details.");
  if (!(await assertMember(parsed.data.businessId))) return fail("You don't have access to this business.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_business_appointment", {
    p_business_id: parsed.data.businessId,
    p_customer_id: parsed.data.customerId,
    p_service_id: parsed.data.serviceId,
    p_employee_id: parsed.data.employeeId,
    p_starts_at: parsed.data.startsAt,
    p_notes: parsed.data.notes,
  });
  if (error) return dbFail(error);
  refresh();
  return { ok: true, data: { id: data }, message: "Appointment created." };
}
