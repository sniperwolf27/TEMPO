"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh, updateTag } from "next/cache";
import { z } from "@/lib/validation/zod";
import { ACTIVE_BUSINESS_COOKIE, assertManager, db, getCurrentProfile, getMemberships } from "@/lib/auth";
import { attempt, fail, type ActionResult } from "@/lib/errors";
import { env } from "@/lib/env";
import { isOwnMedia } from "@/lib/media";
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
const NOT_FOUND = "No encontramos ese elemento.";
const BAD_IMAGE = "La imagen no es válida.";

function invalidateCatalog(businessId: string) {
  updateTag("catalog");
  updateTag(`business-${businessId}`);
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
  const d = parsed.data;
  const result = await attempt(() =>
    db((tx) => tx<{ id: string }[]>`
      select public.create_business(${d.name}, ${d.slug}, ${d.categoryId}, ${d.timezone},
                                    ${d.tagline || ""}, ${d.city || ""}, ${d.country || ""}, ${d.currency}) as id`),
  );
  if (!result.ok) {
    if (result.result.ok === false && result.result.code === "slug_taken") return fail(result.result.error, { slug: [result.result.error] });
    return result.result;
  }
  const id = result.value[0].id;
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
  const d = parsed.data;
  const result = await attempt(() =>
    db(async (tx) => {
      const imagesOk =
        (await isOwnMedia(tx, input.logoUrl, "business-media", businessId)) &&
        (await isOwnMedia(tx, input.coverUrl, "business-media", businessId));
      if (!imagesOk) return "bad-image" as const;
      const rows = await tx`
        update public.businesses set
          name = ${d.name}, slug = ${d.slug}, category_id = ${d.categoryId}, tagline = ${d.tagline || ""},
          description = ${d.description || ""}, email = ${d.email || null}, phone = ${d.phone || null},
          website = ${d.website || null}, address_line = ${d.addressLine || ""}, city = ${d.city || ""},
          region = ${d.region || ""}, postal_code = ${d.postalCode || ""}, country = ${d.country || ""},
          timezone = ${d.timezone}, currency = ${d.currency.toUpperCase()},
          logo_url = ${input.logoUrl || null}, cover_url = ${input.coverUrl || null},
          brand_color = ${d.brandColor || null}, whatsapp = ${d.whatsapp || null}, instagram = ${d.instagram || null}
        where id = ${businessId}
        returning id`;
      return rows.length ? ("ok" as const) : ("missing" as const);
    }),
  );
  if (!result.ok) {
    if (result.result.ok === false && result.result.code === "23505") return fail("Esa dirección web ya está en uso.", { slug: ["Ya está en uso"] });
    return result.result;
  }
  if (result.value === "bad-image") return fail(BAD_IMAGE);
  if (result.value === "missing") return fail(NOT_FOUND);
  invalidateCatalog(businessId);
  return { ok: true, message: "Perfil del negocio guardado." };
}

export async function saveOpeningHours(businessId: string, input: OpeningHoursInput): Promise<ActionResult> {
  const parsed = openingHoursSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const hours = parsed.data.days.filter((d) => d.open).map((d) => ({ weekday: d.weekday, opens_at: d.opensAt, closes_at: d.closesAt }));
  const result = await attempt(() => db((tx) => tx`select public.save_business_hours(${businessId}, ${tx.json(hours)})`));
  if (!result.ok) return result.result;
  invalidateCatalog(businessId);
  return { ok: true, message: "Horario guardado." };
}

export async function saveBookingSettings(businessId: string, input: BookingSettingsInput): Promise<ActionResult> {
  const parsed = bookingSettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const d = parsed.data;
  const result = await attempt(() =>
    db((tx) => tx`
      update public.business_settings set
        slot_interval_minutes = ${d.slotIntervalMinutes}, min_notice_minutes = ${d.minNoticeMinutes},
        max_advance_days = ${d.maxAdvanceDays}, cancellation_window_hours = ${d.cancellationWindowHours},
        reschedule_window_hours = ${d.rescheduleWindowHours}, auto_confirm = ${d.autoConfirm},
        allow_any_professional = ${d.allowAnyProfessional}, allow_guest_booking = ${d.allowGuestBooking},
        reminder_hours = ${d.reminderHours}, email_new_bookings = ${d.emailNewBookings},
        booking_policy_text = ${d.bookingPolicyText || ""}
      where business_id = ${businessId}
      returning business_id`),
  );
  if (!result.ok) return result.result;
  if (!result.value.length) return fail(NOT_FOUND);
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

  const result = await attempt(() =>
    db((tx) => tx`
      insert into public.schedule_exceptions (business_id, employee_id, kind, starts_at, ends_at, reason)
      values (${businessId}, ${d.employeeId || null}, ${d.kind}, ${startsAt.toISOString()}, ${endsAt.toISOString()}, ${d.reason || ""})`),
  );
  if (!result.ok) return result.result;
  refresh();
  return { ok: true, message: "Tiempo bloqueado." };
}

export async function deleteScheduleException(businessId: string, exceptionId: string): Promise<ActionResult> {
  if (!uuid.safeParse(exceptionId).success) return fail("Solicitud no válida.");
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const result = await attempt(() =>
    db((tx) => tx`delete from public.schedule_exceptions where id = ${exceptionId} and business_id = ${businessId}`),
  );
  if (!result.ok) return result.result;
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
  const priceCents = Math.round(d.price * 100);

  // One transaction: the service and who provides it are saved together.
  const result = await attempt(() =>
    db(async (tx) => {
      const [row] = serviceId
        ? await tx<{ id: string }[]>`
            update public.services set
              name = ${d.name}, description = ${d.description || ""}, category = ${d.category || ""},
              price_cents = ${priceCents}, duration_minutes = ${d.durationMinutes},
              buffer_minutes = ${d.bufferMinutes}, is_active = ${d.isActive}
            where id = ${serviceId} and business_id = ${businessId}
            returning id`
        : await tx<{ id: string }[]>`
            insert into public.services (business_id, name, description, category, price_cents, duration_minutes, buffer_minutes, is_active)
            values (${businessId}, ${d.name}, ${d.description || ""}, ${d.category || ""}, ${priceCents},
                    ${d.durationMinutes}, ${d.bufferMinutes}, ${d.isActive})
            returning id`;
      if (!row) return null;
      await tx`delete from public.employee_services where service_id = ${row.id}`;
      if (d.employeeIds.length) {
        await tx`
          insert into public.employee_services (business_id, employee_id, service_id)
          select ${businessId}, unnest(${d.employeeIds}::uuid[]), ${row.id}`;
      }
      return row.id;
    }),
  );
  if (!result.ok) return result.result;
  if (!result.value) return fail(NOT_FOUND);
  invalidateCatalog(businessId);
  return { ok: true, data: { id: result.value }, message: serviceId ? "Servicio actualizado." : "Servicio creado." };
}

export async function deleteService(businessId: string, serviceId: string): Promise<ActionResult> {
  if (!uuid.safeParse(serviceId).success) return fail("Servicio no válido.");
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const result = await attempt(() =>
    db(async (tx) => {
      const [{ count }] = await tx<{ count: number }[]>`select count(*) from public.appointments where service_id = ${serviceId}`;
      if (count) {
        // Keep history intact: archive instead of deleting.
        await tx`update public.services set is_active = false where id = ${serviceId} and business_id = ${businessId}`;
        return "archived" as const;
      }
      await tx`delete from public.services where id = ${serviceId} and business_id = ${businessId}`;
      return "deleted" as const;
    }),
  );
  if (!result.ok) return result.result;
  invalidateCatalog(businessId);
  return result.value === "archived"
    ? { ok: true, message: "Este servicio tiene reservas, así que se desactivó (oculto para los clientes) en lugar de eliminarse, para conservar su historial." }
    : { ok: true, message: "Servicio eliminado." };
}

// -----------------------------------------------------------------------------
// Employees
// -----------------------------------------------------------------------------
export async function saveEmployee(businessId: string, employeeId: string | null, input: EmployeeInput): Promise<ActionResult<{ id: string }>> {
  const parsed = employeeSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (employeeId && !uuid.safeParse(employeeId).success) return fail("Miembro del equipo no válido.");
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const d = parsed.data;
  const schedule = d.schedule
    .filter((s) => s.working)
    .map((s) => ({
      weekday: s.weekday,
      start_time: s.startTime,
      end_time: s.endTime,
      break_start: s.hasBreak ? s.breakStart : "",
      break_end: s.hasBreak ? s.breakEnd : "",
    }));

  const result = await attempt(() =>
    db(async (tx) => {
      if (!(await isOwnMedia(tx, d.avatarUrl, "business-media", businessId))) return "bad-image" as const;
      const [row] = employeeId
        ? await tx<{ id: string }[]>`
            update public.employees set
              full_name = ${d.fullName}, title = ${d.title || ""}, bio = ${d.bio || ""}, color = ${d.color},
              is_active = ${d.isActive}, avatar_url = ${d.avatarUrl || null}
            where id = ${employeeId} and business_id = ${businessId}
            returning id`
        : await tx<{ id: string }[]>`
            insert into public.employees (business_id, full_name, title, bio, color, is_active, avatar_url)
            values (${businessId}, ${d.fullName}, ${d.title || ""}, ${d.bio || ""}, ${d.color}, ${d.isActive}, ${d.avatarUrl || null})
            returning id`;
      if (!row) return null;
      await tx`select public.save_employee_assignments(${row.id}, ${d.serviceIds}::uuid[], ${tx.json(schedule)})`;
      return row.id;
    }),
  );
  if (!result.ok) return result.result;
  if (result.value === "bad-image") return fail(BAD_IMAGE);
  if (!result.value) return fail(NOT_FOUND);
  invalidateCatalog(businessId);
  return { ok: true, data: { id: result.value }, message: employeeId ? "Miembro del equipo actualizado." : "Miembro del equipo añadido." };
}

export async function deleteEmployee(businessId: string, employeeId: string): Promise<ActionResult> {
  if (!uuid.safeParse(employeeId).success) return fail("Miembro del equipo no válido.");
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const result = await attempt(() =>
    db(async (tx) => {
      const [{ total, upcoming }] = await tx<{ total: number; upcoming: number }[]>`
        select count(*) as total,
               count(*) filter (where status in ('pending', 'confirmed') and starts_at >= now()) as upcoming
        from public.appointments where employee_id = ${employeeId}`;
      if (upcoming) return { upcoming };
      if (total) {
        await tx`update public.employees set is_active = false where id = ${employeeId} and business_id = ${businessId}`;
        return { archived: true };
      }
      await tx`delete from public.employees where id = ${employeeId} and business_id = ${businessId}`;
      return { deleted: true };
    }),
  );
  if (!result.ok) return result.result;
  const v = result.value;
  if ("upcoming" in v) return fail(`Este miembro del equipo tiene ${v.upcoming} citas próximas. Reasígnalas o cancélalas primero.`);
  invalidateCatalog(businessId);
  return "archived" in v
    ? { ok: true, message: "Este miembro del equipo tiene reservas anteriores, así que se desactivó en lugar de eliminarse." }
    : { ok: true, message: "Miembro del equipo eliminado." };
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
  const result = await attempt(() =>
    db((tx) =>
      customerId
        ? tx<{ id: string }[]>`
            update public.customers set full_name = ${d.fullName}, email = ${d.email || null}, phone = ${d.phone || null}, notes = ${d.notes || ""}
            where id = ${customerId} and business_id = ${businessId}
            returning id`
        : tx<{ id: string }[]>`
            insert into public.customers (business_id, full_name, email, phone, notes)
            values (${businessId}, ${d.fullName}, ${d.email || null}, ${d.phone || null}, ${d.notes || ""})
            returning id`,
    ),
  );
  if (!result.ok) return result.result;
  if (!result.value.length) return fail(NOT_FOUND);
  refresh();
  return { ok: true, data: { id: result.value[0].id }, message: customerId ? "Cliente actualizado." : "Cliente añadido." };
}

/** Adds an uploaded image (already in this business's media folder) to the public gallery. */
export async function addBusinessPhoto(businessId: string, url: string): Promise<ActionResult> {
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const result = await attempt(() =>
    db(async (tx) => {
      if (!url || !(await isOwnMedia(tx, url, "business-media", businessId))) return "bad-image" as const;
      await tx`insert into public.business_photos (business_id, url, sort_order)
               values (${businessId}, ${url}, (select coalesce(max(sort_order), 0) + 1 from public.business_photos where business_id = ${businessId}))`;
      return "ok" as const;
    }),
  );
  if (!result.ok) return result.result;
  if (result.value === "bad-image") return fail(BAD_IMAGE);
  invalidateCatalog(businessId);
  refresh();
  return { ok: true, message: "Foto añadida." };
}

export async function removeBusinessPhoto(businessId: string, photoId: string): Promise<ActionResult> {
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  const result = await attempt(() =>
    db((tx) => tx`delete from public.business_photos where id = ${photoId} and business_id = ${businessId} returning id`),
  );
  if (!result.ok) return result.result;
  invalidateCatalog(businessId);
  refresh();
  return { ok: true, message: "Foto quitada." };
}

/** Creates (or replaces) the signed-in member's private calendar feed URL. */
export async function resetCalendarFeed(businessId: string): Promise<ActionResult<{ url: string }>> {
  const result = await attempt(() => db((tx) => tx<{ token: string }[]>`select public.reset_calendar_feed(${businessId}) as token`));
  if (!result.ok) return result.result;
  return { ok: true, data: { url: `${env.siteUrl}/api/calendar/${result.value[0].token}.ics` } };
}

const importRowSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().max(254).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  notes: z.string().trim().max(4000).optional().default(""),
});

/** Imports customers from a spreadsheet; rows whose email or phone already exists are skipped. */
export async function importCustomers(
  businessId: string,
  rows: z.input<typeof importRowSchema>[],
): Promise<ActionResult<{ created: number; skipped: number }>> {
  if (!(await requireManagerOf(businessId))) return fail(NOT_ALLOWED);
  if (!Array.isArray(rows) || rows.length === 0) return fail("El archivo no tiene clientes.");
  if (rows.length > 2000) return fail("Importa como máximo 2000 clientes a la vez.");
  const valid = rows
    .map((r) => importRowSchema.safeParse(r))
    .filter((r) => r.success)
    .map((r) => r.data)
    .map((r) => ({ ...r, email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email) ? r.email : "" }));
  const result = await attempt(() =>
    db(async (tx) => {
      const inserted = await tx<{ id: string }[]>`
        insert into public.customers (business_id, full_name, email, phone, notes)
        select ${businessId}::uuid, r.full_name, nullif(r.email, ''), nullif(r.phone, ''), r.notes
        from jsonb_to_recordset(${tx.json(valid.map((r) => ({ full_name: r.fullName, email: r.email, phone: r.phone, notes: r.notes })))})
             as r(full_name text, email text, phone text, notes text)
        where not exists (
          select 1 from public.customers c
          where c.business_id = ${businessId}
            and ((nullif(r.email, '') is not null and lower(c.email) = r.email)
                 or (length(regexp_replace(r.phone, '\\D', '', 'g')) >= 7
                     and regexp_replace(coalesce(c.phone, ''), '\\D', '', 'g') = regexp_replace(r.phone, '\\D', '', 'g'))))
        returning id`;
      return inserted.length;
    }),
  );
  if (!result.ok) return result.result;
  refresh();
  const created = result.value;
  return { ok: true, data: { created, skipped: rows.length - created }, message: `${created} clientes importados.` };
}
