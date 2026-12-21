"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "@/lib/validation/zod";
import { getCurrentProfile } from "@/lib/auth";
import { dbFail, fail, type ActionResult } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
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
  const supabase = await createClient();
  const { error } = await supabase
    .from("businesses")
    .update({ status, status_reason: status === "active" ? null : reason || null })
    .eq("id", businessId);
  if (error) return dbFail(error);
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

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ role, is_active: isActive }).eq("id", userId);
  if (error) return dbFail(error);

  // Also block sign-in at the auth layer when a secret key is configured.
  let note = "";
  const admin = createAdminClient();
  if (admin) {
    const { error: banError } = await admin.auth.admin.updateUserById(userId, { ban_duration: isActive ? "none" : "876000h" });
    if (banError) note = " No se pudo bloquear el inicio de sesión en Supabase Auth; la cuenta sigue sin acceso a la app.";
  }
  refresh();
  return { ok: true, message: `Usuario actualizado.${note}` };
}

export async function saveCategory(categoryId: string | null, input: CategoryInput): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (categoryId && !z.uuid().safeParse(categoryId).success) return fail("Categoría no válida.");
  if (!(await requireAdminActor())) return fail(NOT_ADMIN);
  const d = parsed.data;
  const row = { name: d.name, slug: d.slug, description: d.description || "", icon: d.icon, sort_order: d.sortOrder, is_active: d.isActive };
  const supabase = await createClient();
  const { error } = categoryId
    ? await supabase.from("business_categories").update(row).eq("id", categoryId)
    : await supabase.from("business_categories").insert(row);
  if (error) {
    if (error.code === "23505") return fail("Ese identificador ya está en uso.", { slug: ["Ya está en uso"] });
    return dbFail(error);
  }
  updateTag("catalog");
  refresh();
  return { ok: true, message: categoryId ? "Categoría actualizada." : "Categoría creada." };
}

export async function deleteCategory(categoryId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(categoryId).success) return fail("Categoría no válida.");
  if (!(await requireAdminActor())) return fail(NOT_ADMIN);
  const supabase = await createClient();
  const { count } = await supabase.from("businesses").select("id", { count: "exact", head: true }).eq("category_id", categoryId);
  if (count) return fail(`${count} ${count === 1 ? "negocio usa" : "negocios usan"} esta categoría. Ocúltala o muévelos primero.`);
  const { error } = await supabase.from("business_categories").delete().eq("id", categoryId);
  if (error) return dbFail(error);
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
  const supabase = await createClient();
  const { error } = await supabase
    .from("platform_settings")
    .update({
      platform_name: d.platformName,
      support_email: d.supportEmail,
      allow_business_signup: d.allowBusinessSignup,
      require_business_approval: d.requireBusinessApproval,
      default_timezone: d.defaultTimezone,
      default_currency: d.defaultCurrency.toUpperCase(),
    })
    .eq("id", true);
  if (error) return dbFail(error);
  updateTag("catalog");
  updateTag("platform-settings");
  refresh();
  return { ok: true, message: "Configuración guardada." };
}
