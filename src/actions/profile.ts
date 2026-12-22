"use server";

import { refresh } from "next/cache";
import { z } from "@/lib/validation/zod";
import { getCurrentProfile } from "@/lib/auth";
import { attempt, fail, type ActionResult } from "@/lib/errors";
import { asSystem, asUser } from "@/lib/db";
import { isOwnMedia } from "@/lib/media";
import { passwordSchema } from "@/lib/validation/auth";
import { profileSchema, type ProfileInput } from "@/lib/validation/catalog";

export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return fail("Revisa los campos marcados.", z.flattenError(parsed.error).fieldErrors);
  const profile = await getCurrentProfile();
  if (!profile) return fail("Inicia sesión para continuar.");
  if (!Intl.supportedValuesOf("timeZone").includes(parsed.data.timezone) && parsed.data.timezone !== "UTC") {
    return fail("Elige una zona horaria válida.", { timezone: ["Zona horaria desconocida"] });
  }
  const d = parsed.data;
  const result = await attempt(() =>
    asUser(profile.id, async (tx) => {
      if (!(await isOwnMedia(tx, d.avatarUrl, "avatars", profile.id))) return false;
      await tx`update public.profiles
               set full_name = ${d.fullName}, phone = ${d.phone || null}, timezone = ${d.timezone}, avatar_url = ${d.avatarUrl || null}
               where id = ${profile.id}`;
      return true;
    }),
  );
  if (!result.ok) return result.result;
  if (!result.value) return fail("La imagen no es válida.");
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
  const outcome = await asSystem(async (tx) => {
    const [row] = await tx<{ ok: boolean; same: boolean }[]>`
      select encrypted_password = extensions.crypt(${parsed.data.current}, encrypted_password) as ok,
             encrypted_password = extensions.crypt(${parsed.data.password}, encrypted_password) as same
      from auth.users where id = ${profile.id}`;
    if (!row?.ok) return "wrong" as const;
    if (row.same) return "same" as const;
    await tx`update auth.users set encrypted_password = extensions.crypt(${parsed.data.password}, extensions.gen_salt('bf', 10)), updated_at = now()
             where id = ${profile.id}`;
    return "ok" as const;
  });
  if (outcome === "wrong") return fail("Tu contraseña actual no es correcta.", { current: ["Contraseña incorrecta"] });
  if (outcome === "same") return fail("Elige una contraseña diferente.", { password: ["Debe ser distinta de la actual"] });
  return { ok: true, message: "Contraseña actualizada." };
}
