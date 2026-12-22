"use server";

import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { asSystem, asUser } from "@/lib/db";
import { emailConfigured, emailLayout, sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { attempt, fail, type ActionResult } from "@/lib/errors";
import { homeFor } from "@/lib/auth";
import { endSession, getSessionUserId, startSession } from "@/lib/session";
import { safeRedirectPath } from "@/lib/utils";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  type ForgotPasswordInput,
  type ResetPasswordInput,
  type SignInInput,
  type SignUpInput,
} from "@/lib/validation/auth";
import { z } from "@/lib/validation/zod";

const BCRYPT_COST = 10;

/** The visitor's IP as seen by Railway's proxy (first hop of X-Forwarded-For). */
async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}
const RESET_TTL_MINUTES = 60;


const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function signIn(input: SignInInput): Promise<ActionResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return fail("Revisa los campos marcados.", z.flattenError(parsed.error).fieldErrors);
  const { email, password } = parsed.data;
  const ip = await clientIp();

  // Brute-force protection: 5 failures per account or 30 per IP in 15 minutes.
  const [limits] = await asSystem((tx) => tx<{ by_email: number; by_ip: number }[]>`
    select count(*) filter (where email = ${email}) as by_email,
           count(*) filter (where ip = ${ip}) as by_ip
    from auth.login_attempts
    where not success and created_at > now() - interval '15 minutes' and (email = ${email} or ip = ${ip})`);
  if (limits.by_email >= 5 || limits.by_ip >= 30) {
    return fail("Demasiados intentos fallidos. Espera 15 minutos o restablece tu contraseña.");
  }

  const account = await asSystem(async (tx) => {
    const [row] = await tx<{ id: string; ok: boolean; role: "customer" | "business_owner" | "admin"; is_active: boolean }[]>`
      select u.id, u.encrypted_password = extensions.crypt(${password}, u.encrypted_password) as ok, p.role, p.is_active
      from auth.users u join public.profiles p on p.id = u.id
      where u.email = ${email}`;
    // Spend the same time hashing when the email is unknown.
    if (!row) await tx`select extensions.crypt(${password}, extensions.gen_salt('bf', ${BCRYPT_COST}))`;
    if (row?.ok && row.is_active) await tx`update auth.users set last_sign_in_at = now() where id = ${row.id}`;
    await tx`insert into auth.login_attempts (email, ip, success) values (${email}, ${ip}, ${Boolean(row?.ok)})`;
    return row;
  });

  if (!account?.ok) return fail("Correo o contraseña incorrectos.");
  if (!account.is_active) return fail("Esta cuenta ha sido desactivada. Contacta con soporte si crees que es un error.");

  await startSession(account.id);
  redirect(safeRedirectPath(parsed.data.next, homeFor(account)));
}

export async function signUp(input: SignUpInput): Promise<ActionResult> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return fail("Revisa los campos marcados.", z.flattenError(parsed.error).fieldErrors);
  const { email, password, fullName, accountType, timezone, next } = parsed.data;
  const validTz = timezone && Intl.supportedValuesOf("timeZone").includes(timezone) ? timezone : "UTC";

  const result = await asSystem(async (tx) => {
    if (accountType === "business") {
      const [settings] = await tx<{ allow_business_signup: boolean }[]>`select allow_business_signup from public.platform_settings limit 1`;
      if (settings && !settings.allow_business_signup) return { closed: true as const };
    }
    const [existing] = await tx`select 1 from auth.users where email = ${email}`;
    if (existing) return { exists: true as const };
    const [user] = await tx<{ id: string }[]>`
      insert into auth.users (email, encrypted_password, raw_user_meta_data, last_sign_in_at)
      values (${email}, extensions.crypt(${password}, extensions.gen_salt('bf', ${BCRYPT_COST})),
              ${tx.json({ full_name: fullName, account_type: accountType, timezone: validTz })}, now())
      returning id`;
    // The platform owner named in ADMIN_EMAIL becomes administrator on sign-up.
    if (process.env.ADMIN_EMAIL && process.env.ADMIN_EMAIL.trim().toLowerCase() === email) {
      await tx`update public.profiles set role = 'admin' where id = ${user.id}`;
    }
    return { id: user.id };
  });

  if ("closed" in result) return fail("El registro de negocios está cerrado por ahora. Aún puedes crear una cuenta de cliente.");
  if ("exists" in result) {
    return fail("Ya existe una cuenta con este correo. Prueba a iniciar sesión.", { email: ["Ya está registrado"] });
  }

  await startSession(result.id);
  redirect(accountType === "business" ? "/onboarding" : safeRedirectPath(next, "/account"));
}

export async function requestPasswordReset(input: ForgotPasswordInput): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Introduce un correo electrónico válido.", z.flattenError(parsed.error).fieldErrors);
  const devMode = process.env.NODE_ENV !== "production";
  if (!emailConfigured() && !devMode) {
    return fail("La recuperación de contraseña por correo no está disponible ahora mismo. Contacta con soporte.");
  }

  const token = randomBytes(32).toString("base64url");
  const issued = await asSystem(async (tx) => {
    const [user] = await tx<{ id: string; recent: number }[]>`
      select u.id,
             (select count(*) from auth.password_resets r where r.user_id = u.id and r.created_at > now() - interval '15 minutes') as recent
      from auth.users u join public.profiles p on p.id = u.id
      where u.email = ${parsed.data.email} and p.is_active`;
    if (!user) return false;
    if (user.recent >= 3) return "throttled" as const;
    await tx`insert into auth.password_resets (token_hash, user_id, expires_at)
             values (${tokenHash(token)}, ${user.id}, now() + make_interval(mins => ${RESET_TTL_MINUTES}))`;
    return true;
  });

  if (issued === "throttled") return fail("Demasiados intentos. Espera unos minutos y vuelve a intentarlo.");
  if (issued) {
    // Always the configured site URL, never the request's Host header: a forged
    // host would email the victim a reset link pointing at the attacker's site.
    const link = `${env.siteUrl}/reset-password?token=${token}`;
    if (emailConfigured()) {
      try {
        await sendEmail({
          to: parsed.data.email,
          subject: "Restablece tu contraseña de Tempo",
          text: `Para elegir una nueva contraseña abre este enlace (caduca en una hora): ${link}\n\nSi no lo pediste tú, ignora este correo.`,
          html: emailLayout({
            title: "Restablece tu contraseña",
            body: "Recibimos una solicitud para cambiar la contraseña de tu cuenta de Tempo. El enlace caduca en una hora.",
            cta: "Elegir nueva contraseña",
            href: link,
            note: "Si no lo pediste tú, ignora este correo: tu contraseña no cambiará.",
          }),
        });
      } catch (error) {
        console.error("[auth.reset] email failed", error);
        // The link never arrived: don't let it count against the 3-per-15-minutes limit.
        await asSystem((tx) => tx`delete from auth.password_resets where token_hash = ${tokenHash(token)}`);
        return fail("No pudimos enviar el correo. Inténtalo de nuevo en unos minutos.");
      }
    } else {
      console.info(`[auth.reset] Correo no configurado (desarrollo). Enlace para ${parsed.data.email}: ${link}`);
    }
  }
  // Same answer whether or not the email exists.
  return { ok: true, message: "Si existe una cuenta con ese correo, te enviamos un enlace para restablecer la contraseña." };
}

export async function resetPassword(input: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Revisa los campos marcados.", z.flattenError(parsed.error).fieldErrors);

  const userId = await asSystem(async (tx) => {
    const [reset] = await tx<{ user_id: string }[]>`
      update auth.password_resets set used_at = now()
      where token_hash = ${tokenHash(parsed.data.token)} and used_at is null and expires_at > now()
      returning user_id`;
    if (!reset) return null;
    await tx`update auth.users
             set encrypted_password = extensions.crypt(${parsed.data.password}, extensions.gen_salt('bf', ${BCRYPT_COST})),
                 updated_at = now()
             where id = ${reset.user_id}`;
    await tx`delete from auth.password_resets where user_id = ${reset.user_id} and used_at is null`;
    const [profile] = await tx<{ is_active: boolean }[]>`select is_active from public.profiles where id = ${reset.user_id}`;
    return profile?.is_active ? reset.user_id : null;
  });

  if (!userId) return fail("El enlace no es válido o ha caducado. Solicita uno nuevo.");
  await startSession(userId);
  return { ok: true, message: "Tu contraseña se actualizó." };
}

export async function signOut() {
  await endSession();
  redirect("/");
}

/** The signed-in person deletes their own account after re-entering their password. */
export async function deleteAccount(password: string): Promise<ActionResult> {
  const userId = await getSessionUserId();
  if (!userId) return fail("Inicia sesión de nuevo.");
  const [check] = await asSystem((tx) => tx<{ ok: boolean }[]>`
    select encrypted_password = extensions.crypt(${String(password ?? "")}, encrypted_password) as ok from auth.users where id = ${userId}`);
  if (!check?.ok) return fail("La contraseña no es correcta.");
  const result = await attempt(() => asUser(userId, (tx) => tx`select public.delete_my_account()`));
  if (!result.ok) return result.result;
  await endSession();
  redirect("/?cuenta=eliminada");
}
