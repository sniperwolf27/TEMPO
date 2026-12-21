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
import { z } from "zod";

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : env.siteUrl;
}

export async function signIn(input: SignInInput): Promise<ActionResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error || !data.user) {
    return fail(
      error?.code === "email_not_confirmed"
        ? "Please confirm your email address first — check your inbox."
        : error?.code === "user_banned"
          ? "This account has been deactivated. Contact support if you think this is a mistake."
          : "Incorrect email or password.",
    );
  }

  const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", data.user.id).single();
  if (!profile?.is_active) {
    await supabase.auth.signOut();
    return fail("This account has been deactivated. Contact support if you think this is a mistake.");
  }

  redirect(safeRedirectPath(parsed.data.next, homeFor(profile)));
}

export async function signUp(input: SignUpInput): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  const { email, password, fullName, accountType, timezone, next } = parsed.data;

  const supabase = await createClient();
  if (accountType === "business") {
    const { data: settings } = await supabase.from("platform_settings").select("allow_business_signup").single();
    if (settings && !settings.allow_business_signup) {
      return fail("Business registrations are currently closed. You can still create a customer account.");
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
      return fail("An account with this email already exists. Try signing in.", { email: ["Already registered"] });
    }
    if (error.code === "weak_password") return fail(error.message, { password: [error.message] });
    console.error("[auth.signUp]", error.code, error.message);
    return fail("We couldn't create your account. Please try again.");
  }

  // With email confirmation enabled no session is returned yet.
  if (!data.session) return { ok: true, data: { needsConfirmation: true } };
  redirect(destination);
}

export async function requestPasswordReset(input: ForgotPasswordInput): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Enter a valid email address.", z.flattenError(parsed.error).fieldErrors);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await origin()}/auth/callback?next=/reset-password`,
  });
  if (error && error.status !== 429) console.error("[auth.reset]", error.code, error.message);
  if (error?.status === 429) return fail("Too many requests. Please wait a minute and try again.");
  // Always succeed so the response does not reveal which emails are registered.
  return { ok: true, message: "If an account exists for that email, a reset link is on its way." };
}

export async function updatePassword(input: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return fail("Your reset link has expired. Please request a new one.");
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return fail(error.code === "same_password" ? "Choose a password you haven't used before." : error.message);
  }
  return { ok: true, message: "Your password has been updated." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
