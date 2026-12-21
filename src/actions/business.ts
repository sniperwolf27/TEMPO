"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh, updateTag } from "next/cache";
import { z } from "@/lib/validation/zod";
import { ACTIVE_BUSINESS_COOKIE, assertManager, getCurrentProfile, getMemberships } from "@/lib/auth";
import { dbFail, fail, type ActionResult } from "@/lib/errors";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  bookingSettingsSchema,
  businessProfileSchema,
  createBusinessSchema,
  exceptionSchema,
  openingHoursSchema,
  type BookingSettingsInput,
  type BusinessProfileInput,
  type CreateBusinessInput,
  type ExceptionInput,
  type OpeningHoursInput,
} from "@/lib/validation/business";
import {
  customerSchema,
  employeeSchema,
  serviceSchema,
  type CustomerInput,
  type EmployeeInput,
  type ServiceInput,
} from "@/lib/validation/catalog";
import { localDateTime, startOfLocalDay } from "@/lib/format";

const uuid = z.uuid();
const invalid = (error: z.ZodError) => fail("Revisa los campos marcados.", z.flattenError(error).fieldErrors);

function invalidateCatalog(businessId: string) {
  updateTag("catalog");
  updateTag(`business-${businessId}`);
}

function isBusinessMediaUrl(url: string | null | undefined, businessId: string) {
  return !url || url.startsWith(`${env.supabaseUrl}/storage/v1/object/public/business-media/${businessId}/`);
}

async function requireManagerOf(businessId: string) {
  if (!uuid.safeParse(businessId).success) return null;
  return assertManager(businessId);
}

const NOT_ALLOWED = "No tienes permiso para gestionar este negocio.";

// -----------------------------------------------------------------------------
// Onboarding & context
// -----------------------------------------------------------------------------
export async function createBusiness(input: CreateBusinessInput): Promise<ActionResult> {
  const parsed = createBusinessSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await getCurrentProfile())) return fail("Inicia sesión para continuar.");
  if (!Intl.supportedValuesOf("timeZone").includes(parsed.data.timezone) && parsed.data.timezone !== "UTC") {
    return fail("Elige una zona horaria válida.", { timezone: ["Zona horaria desconocida"] });
  }
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_business", {
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
    p_category_id: parsed.data.categoryId,
    p_timezone: parsed.data.timezone,
    p_tagline: parsed.data.tagline || "",
    p_city: parsed.data.city || "",
    p_country: parsed.data.country || "",
    p_currency: parsed.data.currency,
  });
  if (error) {
    if (error.hint === "slug_taken") return fail(error.message, { slug: [error.message] });
    return dbFail(error);
  }
  (await cookies()).set(ACTIVE_BUSINESS_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  updateTag("catalog");
  redirect("/dashboard?welcome=1");
}

export async function switchBusiness(businessId: string) {
  const memberships = await getMemberships();
  if (!memberships.some((m) => m.business.id === businessId)) return { ok: false as const };
  (await cookies()).set(ACTIVE_BUSINESS_COOKIE, businessId, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/dashboard");
}

// -----------------------------------------------------------------------------
// Business profile & settings
// -----------------------------------------------------------------------------
export async function updateBusinessProfile(
  businessId: string,
  input: BusinessProfileInput & { logoUrl?: string | null; coverUrl?: string | null },
): Promise<ActionResult> {
  const parsed = businessProfileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  if (!isBusinessMediaUrl(input.logoUrl, businessId) || !isBusinessMediaUrl(input.coverUrl, businessId)) return fail("La imagen no es válida.");
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("businesses")
    .update({
      name: d.name,
      slug: d.slug,
      category_id: d.categoryId,
      tagline: d.tagline || "",
      description: d.description || "",
      email: d.email || null,
      phone: d.phone || null,
      website: d.website || null,
      address_line: d.addressLine || "",
      city: d.city || "",
      region: d.region || "",
      postal_code: d.postalCode || "",
      country: d.country || "",
      timezone: d.timezone,
      currency: d.currency.toUpperCase(),
      logo_url: input.logoUrl || null,
      cover_url: input.coverUrl || null,
    })
    .eq("id", businessId);
  if (error) {
    if (error.code === "23505") return fail("Esa dirección web ya está en uso.", { slug: ["Ya está en uso"] });
    return dbFail(error);
  }
  invalidateCatalog(businessId);
  return { ok: true, message: "Perfil del negocio guardado." };
}

export async function saveOpeningHours(businessId: string, input: OpeningHoursInput): Promise<ActionResult> {
  const parsed = openingHoursSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_business_hours", {
    p_business_id: businessId,
    p_hours: parsed.data.days
      .filter((d) => d.open)
      .map((d) => ({ weekday: d.weekday, opens_at: d.opensAt, closes_at: d.closesAt })),
  });
  if (error) return dbFail(error);
  invalidateCatalog(businessId);
  return { ok: true, message: "Horario guardado." };
}

export async function saveBookingSettings(businessId: string, input: BookingSettingsInput): Promise<ActionResult> {
  const parsed = bookingSettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("business_settings")
    .update({
      slot_interval_minutes: d.slotIntervalMinutes,
      min_notice_minutes: d.minNoticeMinutes,
      max_advance_days: d.maxAdvanceDays,
      cancellation_window_hours: d.cancellationWindowHours,
      reschedule_window_hours: d.rescheduleWindowHours,
      auto_confirm: d.autoConfirm,
      allow_any_professional: d.allowAnyProfessional,
      booking_policy_text: d.bookingPolicyText || "",
    })
    .eq("business_id", businessId);
  if (error) return dbFail(error);
  invalidateCatalog(businessId);
  return { ok: true, message: "Políticas de reserva guardadas." };
}

export async function createScheduleException(businessId: string, input: ExceptionInput): Promise<ActionResult> {
  const parsed = exceptionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const access = await requireManagerOf(businessId);
  if (!access) return fail(NOT_ALLOWED);
  const timezone = access.membership.business.timezone;
  const d = parsed.data;
  const at = (day: string, time?: string) => (time ? localDateTime(day, time, timezone) : startOfLocalDay(day, timezone));
  // Re-derive the end through the zone so DST days are handled correctly.
  const nextDay = (day: string) => {
    const [y, m, dd] = day.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1, dd + 1));
    return next.toISOString().slice(0, 10);
  };
  const startsAt = d.allDay ? at(d.startDate) : at(d.startDate, d.startTime || undefined);
  const endsAt = d.allDay ? at(nextDay(d.endDate)) : at(d.endDate, d.endTime || undefined);
  if (endsAt <= startsAt) return fail("El fin debe ser posterior al inicio.", { endTime: ["El fin debe ser posterior al inicio"] });

  const supabase = await createClient();
  const { error } = await supabase.from("schedule_exceptions").insert({
    business_id: businessId,
    employee_id: d.employeeId || null,
    kind: d.kind,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    reason: d.reason || "",
  });
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Tiempo bloqueado." };
}

export async function deleteScheduleException(businessId: string, exceptionId: string): Promise<ActionResult> {
  if (!uuid.safeParse(exceptionId).success) return fail("Solicitud no válida.");
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const supabase = await createClient();
  const { error } = await supabase.from("schedule_exceptions").delete().eq("id", exceptionId).eq("business_id", businessId);
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Eliminado." };
}

// -----------------------------------------------------------------------------
// Services
// -----------------------------------------------------------------------------
export async function saveService(businessId: string, serviceId: string | null, input: ServiceInput): Promise<ActionResult<{ id: string }>> {
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (serviceId && !uuid.safeParse(serviceId).success) return fail("Servicio no válido.");
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const d = parsed.data;
  const supabase = await createClient();
  const row = {
    business_id: businessId,
    name: d.name,
    description: d.description || "",
    category: d.category || "",
    price_cents: Math.round(d.price * 100),
    duration_minutes: d.durationMinutes,
    buffer_minutes: d.bufferMinutes,
    is_active: d.isActive,
  };
  const { data, error } = serviceId
    ? await supabase.from("services").update(row).eq("id", serviceId).eq("business_id", businessId).select("id").single()
    : await supabase.from("services").insert(row).select("id").single();
  if (error) return dbFail(error);

  // Sync which professionals provide this service.
  const { error: delError } = await supabase.from("employee_services").delete().eq("service_id", data.id);
  if (delError) return dbFail(delError);
  if (d.employeeIds.length) {
    const { error: insError } = await supabase
      .from("employee_services")
      .insert(d.employeeIds.map((employee_id) => ({ business_id: businessId, employee_id, service_id: data.id })));
    if (insError) return dbFail(insError);
  }
  invalidateCatalog(businessId);
  return { ok: true, data: { id: data.id }, message: serviceId ? "Servicio actualizado." : "Servicio creado." };
}

export async function deleteService(businessId: string, serviceId: string): Promise<ActionResult> {
  if (!uuid.safeParse(serviceId).success) return fail("Servicio no válido.");
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const supabase = await createClient();
  const { count } = await supabase.from("appointments").select("id", { count: "exact", head: true }).eq("service_id", serviceId);
  if (count) {
    // Keep history intact: archive instead of deleting.
    const { error } = await supabase.from("services").update({ is_active: false }).eq("id", serviceId).eq("business_id", businessId);
    if (error) return dbFail(error);
    invalidateCatalog(businessId);
    return { ok: true, message: "Este servicio tiene reservas, así que se desactivó (oculto para los clientes) en lugar de eliminarse, para conservar su historial." };
  }
  const { error } = await supabase.from("services").delete().eq("id", serviceId).eq("business_id", businessId);
  if (error) return dbFail(error);
  invalidateCatalog(businessId);
  return { ok: true, message: "Servicio eliminado." };
}

// -----------------------------------------------------------------------------
// Employees
// -----------------------------------------------------------------------------
export async function saveEmployee(businessId: string, employeeId: string | null, input: EmployeeInput): Promise<ActionResult<{ id: string }>> {
  const parsed = employeeSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (employeeId && !uuid.safeParse(employeeId).success) return fail("Miembro del equipo no válido.");
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  if (!isBusinessMediaUrl(parsed.data.avatarUrl, businessId)) return fail("La imagen no es válida.");
  const d = parsed.data;
  const supabase = await createClient();
  const row = {
    business_id: businessId,
    full_name: d.fullName,
    title: d.title || "",
    bio: d.bio || "",
    color: d.color,
    is_active: d.isActive,
    avatar_url: d.avatarUrl || null,
  };
  const { data, error } = employeeId
    ? await supabase.from("employees").update(row).eq("id", employeeId).eq("business_id", businessId).select("id").single()
    : await supabase.from("employees").insert(row).select("id").single();
  if (error) return dbFail(error);

  const { error: assignError } = await supabase.rpc("save_employee_assignments", {
    p_employee_id: data.id,
    p_service_ids: d.serviceIds,
    p_schedule: d.schedule
      .filter((s) => s.working)
      .map((s) => ({
        weekday: s.weekday,
        start_time: s.startTime,
        end_time: s.endTime,
        break_start: s.hasBreak ? s.breakStart : "",
        break_end: s.hasBreak ? s.breakEnd : "",
      })),
  });
  if (assignError) return dbFail(assignError);
  invalidateCatalog(businessId);
  return { ok: true, data: { id: data.id }, message: employeeId ? "Miembro del equipo actualizado." : "Miembro del equipo añadido." };
}

export async function deleteEmployee(businessId: string, employeeId: string): Promise<ActionResult> {
  if (!uuid.safeParse(employeeId).success) return fail("Miembro del equipo no válido.");
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const supabase = await createClient();
  const { count } = await supabase.from("appointments").select("id", { count: "exact", head: true }).eq("employee_id", employeeId);
  if (count) {
    const { count: upcoming } = await supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("employee_id", employeeId)
      .in("status", ["pending", "confirmed"])
      .gte("starts_at", new Date().toISOString());
    if (upcoming) return fail(`Este miembro del equipo tiene ${upcoming} citas próximas. Reasígnalas o cancélalas primero.`);
    const { error } = await supabase.from("employees").update({ is_active: false }).eq("id", employeeId).eq("business_id", businessId);
    if (error) return dbFail(error);
    invalidateCatalog(businessId);
    return { ok: true, message: "Este miembro del equipo tiene reservas anteriores, así que se desactivó en lugar de eliminarse." };
  }
  const { error } = await supabase.from("employees").delete().eq("id", employeeId).eq("business_id", businessId);
  if (error) return dbFail(error);
  invalidateCatalog(businessId);
  return { ok: true, message: "Miembro del equipo eliminado." };
}

// -----------------------------------------------------------------------------
// Customers
// -----------------------------------------------------------------------------
export async function saveCustomer(businessId: string, customerId: string | null, input: CustomerInput): Promise<ActionResult<{ id: string }>> {
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (customerId && !uuid.safeParse(customerId).success) return fail("Cliente no válido.");
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const d = parsed.data;
  const supabase = await createClient();
  const row = { business_id: businessId, full_name: d.fullName, email: d.email || null, phone: d.phone || null, notes: d.notes || "" };
  const { data, error } = customerId
    ? await supabase.from("customers").update(row).eq("id", customerId).eq("business_id", businessId).select("id").single()
    : await supabase.from("customers").insert(row).select("id").single();
  if (error) return dbFail(error);
  refresh();
  return { ok: true, data: { id: data.id }, message: customerId ? "Cliente actualizado." : "Cliente añadido." };
}
