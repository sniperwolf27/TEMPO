"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { fail, type ActionResult } from "@/lib/errors";
import { homeFor } from "@/lib/auth";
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

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : env.siteUrl;
}

export async function signIn(input: SignInInput): Promise<ActionResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return fail("Revisa los campos marcados.", z.flattenError(parsed.error).fieldErrors);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error || !data.user) {
    return fail(
      error?.code === "email_not_confirmed"
        ? "Primero confirma tu correo electrónico: revisa tu bandeja de entrada."
        : error?.code === "user_banned"
          ? "Esta cuenta ha sido desactivada. Contacta con soporte si crees que es un error."
          : "Correo o contraseña incorrectos.",
    );
  }

  const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", data.user.id).single();
  if (!profile?.is_active) {
    await supabase.auth.signOut();
    return fail("Esta cuenta ha sido desactivada. Contacta con soporte si crees que es un error.");
  }

  redirect(safeRedirectPath(parsed.data.next, homeFor(profile)));
}

export async function signUp(input: SignUpInput): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return fail("Revisa los campos marcados.", z.flattenError(parsed.error).fieldErrors);
  const { email, password, fullName, accountType, timezone, next } = parsed.data;

  const supabase = await createClient();
  if (accountType === "business") {
    const { data: settings } = await supabase.from("platform_settings").select("allow_business_signup").single();
    if (settings && !settings.allow_business_signup) {
      return fail("El registro de negocios está cerrado por ahora. Aún puedes crear una cuenta de cliente.");
    }
  }

  const destination = accountType === "business" ? "/onboarding" : safeRedirectPath(next, "/account");
  const validTz = timezone && Intl.supportedValuesOf("timeZone").includes(timezone) ? timezone : "UTC";
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, account_type: accountType, timezone: validTz },
      emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(destination)}`,
    },
  });

  if (error) {
    if (error.code === "user_already_exists" || error.message.toLowerCase().includes("already registered")) {
      return fail("Ya existe una cuenta con este correo. Prueba a iniciar sesión.", { email: ["Ya está registrado"] });
    }
    if (error.code === "weak_password") {
      const msg = "Esa contraseña es demasiado débil. Elige una más segura.";
      return fail(msg, { password: [msg] });
    }
    console.error("[auth.signUp]", error.code, error.message);
    return fail("No pudimos crear tu cuenta. Inténtalo de nuevo.");
  }

  // With email confirmation enabled no session is returned yet.
  if (!data.session) return { ok: true, data: { needsConfirmation: true } };
  redirect(destination);
}

export async function requestPasswordReset(input: ForgotPasswordInput): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Introduce un correo electrónico válido.", z.flattenError(parsed.error).fieldErrors);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await origin()}/auth/callback?next=/reset-password`,
  });
  if (error && error.status !== 429) console.error("[auth.reset]", error.code, error.message);
  if (error?.status === 429) return fail("Demasiados intentos. Espera un minuto y vuelve a intentarlo.");
  // Always succeed so the response does not reveal which emails are registered.
  return { ok: true, message: "Si existe una cuenta con ese correo, te enviamos un enlace para restablecer la contraseña." };
}

export async function updatePassword(input: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Revisa los campos marcados.", z.flattenError(parsed.error).fieldErrors);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return fail("Tu enlace ha caducado. Solicita uno nuevo.");
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return fail(error.code === "same_password"
        ? "Elige una contraseña que no hayas usado antes."
        : error.code === "weak_password"
          ? "Esa contraseña es demasiado débil. Elige una más segura."
          : "No pudimos actualizar la contraseña. Inténtalo de nuevo.");
  }
  return { ok: true, message: "Tu contraseña se actualizó." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
