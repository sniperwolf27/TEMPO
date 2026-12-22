"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "@/lib/validation/zod";
import { db, getCurrentProfile } from "@/lib/auth";
import { emailConfigured, emailLayout, emailProvider, emailSender, sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { attempt, fail, type ActionResult } from "@/lib/errors";
import { categorySchema, type CategoryInput } from "@/lib/validation/catalog";
import { businessStatusSchema, platformSettingsSchema, userUpdateSchema, type PlatformSettingsInput } from "@/lib/validation/admin";

const NOT_ADMIN = "Solo los administradores de la plataforma pueden hacer eso.";
const invalid = (error: z.ZodError) => fail("Revisa los campos marcados.", z.flattenError(error).fieldErrors);

/** Every admin action re-verifies the caller; RLS and guard triggers enforce it again in the database. */
async function requireAdminActor() {
  const profile = await getCurrentProfile();
  return profile && profile.is_active && profile.role === "admin" ? profile : null;
}

export async function setBusinessStatus(input: z.input<typeof businessStatusSchema>): Promise<ActionResult> {
  const parsed = businessStatusSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await requireAdminActor())) return fail(NOT_ADMIN);
  const { businessId, status, reason } = parsed.data;
  if ((status === "suspended" || status === "deactivated") && !reason) {
    return fail("Añade un motivo; el dueño lo verá.", { reason: ["Obligatorio al suspender o desactivar"] });
  }
  const result = await attempt(() =>
    db((tx) => tx`update public.businesses set status = ${status}, status_reason = ${status === "active" ? null : reason || null}
                  where id = ${businessId} returning id`),
  );
  if (!result.ok) return result.result;
  if (!result.value.length) return fail("No encontramos ese negocio.");
  updateTag("catalog");
  updateTag(`business-${businessId}`);
  refresh();
  const verb = { active: "activado", pending: "enviado a revisión", suspended: "suspendido", deactivated: "desactivado" }[status];
  return { ok: true, message: `Negocio ${verb}. Se avisó al dueño.` };
}

export async function updateUser(input: z.input<typeof userUpdateSchema>): Promise<ActionResult> {
  const parsed = userUpdateSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const actor = await requireAdminActor();
  if (!actor) return fail(NOT_ADMIN);
  const { userId, role, isActive } = parsed.data;
  if (userId === actor.id && (role !== "admin" || !isActive)) return fail("No puedes quitarte tu propio acceso de administrador.");

  // A deactivated user loses access at once: sign-in is refused and any open
  // session is treated as signed out (see db() in lib/auth).
  const result = await attempt(() =>
    db((tx) => tx`update public.profiles set role = ${role}, is_active = ${isActive} where id = ${userId} returning id`),
  );
  if (!result.ok) return result.result;
  if (!result.value.length) return fail("No encontramos ese usuario.");
  refresh();
  return { ok: true, message: "Usuario actualizado." };
}

export async function saveCategory(categoryId: string | null, input: CategoryInput): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (categoryId && !z.uuid().safeParse(categoryId).success) return fail("Categoría no válida.");
  if (!(await requireAdminActor())) return fail(NOT_ADMIN);
  const d = parsed.data;
  const result = await attempt(() =>
    db((tx) =>
      categoryId
        ? tx`update public.business_categories
             set name = ${d.name}, slug = ${d.slug}, description = ${d.description || ""}, icon = ${d.icon},
                 sort_order = ${d.sortOrder}, is_active = ${d.isActive}
             where id = ${categoryId}`
        : tx`insert into public.business_categories (name, slug, description, icon, sort_order, is_active)
             values (${d.name}, ${d.slug}, ${d.description || ""}, ${d.icon}, ${d.sortOrder}, ${d.isActive})`,
    ),
  );
  if (!result.ok) {
    if (result.result.ok === false && result.result.code === "23505") return fail("Ese identificador ya está en uso.", { slug: ["Ya está en uso"] });
    return result.result;
  }
  updateTag("catalog");
  refresh();
  return { ok: true, message: categoryId ? "Categoría actualizada." : "Categoría creada." };
}

export async function deleteCategory(categoryId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(categoryId).success) return fail("Categoría no válida.");
  if (!(await requireAdminActor())) return fail(NOT_ADMIN);
  const result = await attempt(() =>
    db(async (tx) => {
      const [{ count }] = await tx<{ count: number }[]>`select count(*) from public.businesses where category_id = ${categoryId}`;
      if (count) return count;
      await tx`delete from public.business_categories where id = ${categoryId}`;
      return 0;
    }),
  );
  if (!result.ok) return result.result;
  const count = result.value;
  if (count) return fail(`${count} ${count === 1 ? "negocio usa" : "negocios usan"} esta categoría. Ocúltala o muévelos primero.`);
  updateTag("catalog");
  refresh();
  return { ok: true, message: "Categoría eliminada." };
}

export async function savePlatformSettings(input: PlatformSettingsInput): Promise<ActionResult> {
  const parsed = platformSettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await requireAdminActor())) return fail(NOT_ADMIN);
  if (!Intl.supportedValuesOf("timeZone").includes(parsed.data.defaultTimezone)) return fail("Elige una zona horaria válida.");
  const d = parsed.data;
  const result = await attempt(() =>
    db((tx) => tx`
      update public.platform_settings set
        platform_name = ${d.platformName}, support_email = ${d.supportEmail},
        allow_business_signup = ${d.allowBusinessSignup}, require_business_approval = ${d.requireBusinessApproval},
        default_timezone = ${d.defaultTimezone}, default_currency = ${d.defaultCurrency.toUpperCase()},
        plan_price = ${d.planPrice}, plan_period = ${d.planPeriod || "al mes"}, plan_note = ${d.planNote},
        sales_whatsapp = ${d.salesWhatsapp}
      where id = true`),
  );
  if (!result.ok) return result.result;
  updateTag("catalog");
  updateTag("platform-settings");
  refresh();
  return { ok: true, message: "Configuración guardada." };
}

/** Sends a test email to the signed-in admin, to check the email setup. */
export async function sendTestEmail(): Promise<ActionResult> {
  const admin = await requireAdminActor();
  if (!admin) return fail(NOT_ADMIN);
  if (!emailConfigured()) return fail("Configura RESEND_API_KEY (o SMTP_URL) en las variables de entorno y vuelve a desplegar.");
  try {
    await sendEmail({
      to: admin.email,
      subject: "Correo de prueba de Tempo",
      text: `Si lees esto, los correos de Tempo funcionan. Remitente: ${emailSender()}.`,
      html: emailLayout({
        title: "Los correos funcionan",
        body: `Este es un correo de prueba enviado con ${emailProvider() === "resend" ? "Resend" : "SMTP"} desde ${emailSender()}.`,
        cta: "Abrir Tempo",
        href: env.siteUrl,
        note: "Lo enviaste desde Administración → Configuración.",
      }),
    });
  } catch (error) {
    console.error("[email] test failed", error);
    return fail(error instanceof Error ? error.message : "No se pudo enviar el correo.");
  }
  return { ok: true, message: `Correo de prueba enviado a ${admin.email}.` };
}
