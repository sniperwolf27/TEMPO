"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { dbFail, fail, type ActionResult } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { passwordSchema } from "@/lib/validation/auth";
import { profileSchema, type ProfileInput } from "@/lib/validation/catalog";
import { env } from "@/lib/env";

function isOwnStorageUrl(url: string | null | undefined, bucket: string) {
  return !url || url.startsWith(`${env.supabaseUrl}/storage/v1/object/public/${bucket}/`);
}

export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  const profile = await getCurrentProfile();
  if (!profile) return fail("Please sign in.");
  if (!Intl.supportedValuesOf("timeZone").includes(parsed.data.timezone) && parsed.data.timezone !== "UTC") {
    return fail("Choose a valid time zone.", { timezone: ["Unknown time zone"] });
  }
  if (!isOwnStorageUrl(parsed.data.avatarUrl, "avatars")) return fail("Invalid image.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: parsed.data.phone || null,
      timezone: parsed.data.timezone,
      avatar_url: parsed.data.avatarUrl || null,
    })
    .eq("id", profile.id);
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Profile saved." };
}

const changePasswordSchema = z
  .object({ current: z.string().min(1, "Enter your current password"), password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

export async function changePassword(input: z.infer<typeof changePasswordSchema>): Promise<ActionResult> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  const profile = await getCurrentProfile();
  if (!profile) return fail("Please sign in.");
  const supabase = await createClient();
  const { error: verifyError } = await supabase.auth.signInWithPassword({ email: profile.email, password: parsed.data.current });
  if (verifyError) return fail("Your current password is incorrect.", { current: ["Incorrect password"] });
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return fail(error.code === "same_password" ? "Choose a different password." : error.message);
  return { ok: true, message: "Password updated." };
}
