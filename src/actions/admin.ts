"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { dbFail, fail, type ActionResult } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { categorySchema, type CategoryInput } from "@/lib/validation/catalog";
import { businessStatusSchema, platformSettingsSchema, userUpdateSchema, type PlatformSettingsInput } from "@/lib/validation/admin";

const NOT_ADMIN = "Only platform administrators can do that.";
const invalid = (error: z.ZodError) => fail("Please check the highlighted fields.", z.flattenError(error).fieldErrors);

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
    return fail("Add a reason; the owner will see it.", { reason: ["Required when suspending or deactivating"] });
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
  const verb = { active: "activated", pending: "moved to review", suspended: "suspended", deactivated: "deactivated" }[status];
  return { ok: true, message: `Business ${verb}. The owner has been notified.` };
}

export async function updateUser(input: z.input<typeof userUpdateSchema>): Promise<ActionResult> {
  const parsed = userUpdateSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const actor = await requireAdminActor();
  if (!actor) return fail(NOT_ADMIN);
  const { userId, role, isActive } = parsed.data;
  if (userId === actor.id && (role !== "admin" || !isActive)) return fail("You can’t remove your own admin access.");

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ role, is_active: isActive }).eq("id", userId);
  if (error) return dbFail(error);

  // Also block sign-in at the auth layer when a secret key is configured.
  let note = "";
  const admin = createAdminClient();
  if (admin) {
    const { error: banError } = await admin.auth.admin.updateUserById(userId, { ban_duration: isActive ? "none" : "876000h" });
    if (banError) note = " Sign-in could not be blocked at the auth layer; the account is still locked out of the app.";
  }
  refresh();
  return { ok: true, message: `User updated.${note}` };
}

export async function saveCategory(categoryId: string | null, input: CategoryInput): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (categoryId && !z.uuid().safeParse(categoryId).success) return fail("Invalid category.");
  if (!(await requireAdminActor())) return fail(NOT_ADMIN);
  const d = parsed.data;
  const row = { name: d.name, slug: d.slug, description: d.description || "", icon: d.icon, sort_order: d.sortOrder, is_active: d.isActive };
  const supabase = await createClient();
  const { error } = categoryId
    ? await supabase.from("business_categories").update(row).eq("id", categoryId)
    : await supabase.from("business_categories").insert(row);
  if (error) {
    if (error.code === "23505") return fail("That slug is already used.", { slug: ["Already used"] });
    return dbFail(error);
  }
  updateTag("catalog");
  refresh();
  return { ok: true, message: categoryId ? "Category updated." : "Category created." };
}

export async function deleteCategory(categoryId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(categoryId).success) return fail("Invalid category.");
  if (!(await requireAdminActor())) return fail(NOT_ADMIN);
  const supabase = await createClient();
  const { count } = await supabase.from("businesses").select("id", { count: "exact", head: true }).eq("category_id", categoryId);
  if (count) return fail(`${count} business${count === 1 ? " uses" : "es use"} this category. Hide it instead, or move them first.`);
  const { error } = await supabase.from("business_categories").delete().eq("id", categoryId);
  if (error) return dbFail(error);
  updateTag("catalog");
  refresh();
  return { ok: true, message: "Category deleted." };
}

export async function savePlatformSettings(input: PlatformSettingsInput): Promise<ActionResult> {
  const parsed = platformSettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await requireAdminActor())) return fail(NOT_ADMIN);
  if (!Intl.supportedValuesOf("timeZone").includes(parsed.data.defaultTimezone)) return fail("Choose a valid time zone.");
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
  return { ok: true, message: "Settings saved." };
}
