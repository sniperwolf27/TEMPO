"use server";

import { refresh } from "next/cache";
import { z } from "@/lib/validation/zod";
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
  if (!parsed.success) return fail("Revisa los campos marcados.", z.flattenError(parsed.error).fieldErrors);
  const profile = await getCurrentProfile();
  if (!profile) return fail("Inicia sesión para continuar.");
  if (!Intl.supportedValuesOf("timeZone").includes(parsed.data.timezone) && parsed.data.timezone !== "UTC") {
    return fail("Elige una zona horaria válida.", { timezone: ["Zona horaria desconocida"] });
  }
  if (!isOwnStorageUrl(parsed.data.avatarUrl, "avatars")) return fail("La imagen no es válida.");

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
  return { ok: true, message: "Perfil guardado." };
}

const changePasswordSchema = z
  .object({ current: z.string().min(1, "Introduce tu contraseña actual"), password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Las contraseñas no coinciden" });

export async function changePassword(input: z.infer<typeof changePasswordSchema>): Promise<ActionResult> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Revisa los campos marcados.", z.flattenError(parsed.error).fieldErrors);
  const profile = await getCurrentProfile();
  if (!profile) return fail("Inicia sesión para continuar.");
  const supabase = await createClient();
  const { error: verifyError } = await supabase.auth.signInWithPassword({ email: profile.email, password: parsed.data.current });
  if (verifyError) return fail("Tu contraseña actual no es correcta.", { current: ["Contraseña incorrecta"] });
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return fail(error.code === "same_password" ? "Elige una contraseña diferente." : "No pudimos actualizar la contraseña. Inténtalo de nuevo.");
  return { ok: true, message: "Contraseña actualizada." };
}
