import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

export type Profile = Tables<"profiles">;
export type Business = Tables<"businesses">;
export type MemberRole = Tables<"business_members">["role"];

export const ACTIVE_BUSINESS_COOKIE = "tempo_business";

/**
 * The verified current user's profile, or null. Deduplicated per request.
 * Identity comes from a verified JWT (getClaims), never from client input.
 */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  return profile ?? null;
});

export async function requireUser(next?: string): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  if (!profile.is_active) redirect("/suspended");
  return profile;
}

export async function requireAdmin(): Promise<Profile> {
  const profile = await requireUser("/admin");
  if (profile.role !== "admin") redirect(homeFor(profile));
  return profile;
}

export function homeFor(profile: Pick<Profile, "role">) {
  if (profile.role === "admin") return "/admin";
  if (profile.role === "business_owner") return "/dashboard";
  return "/account";
}

export type Membership = {
  role: MemberRole;
  business: Pick<Business, "id" | "name" | "slug" | "logo_url" | "status" | "timezone" | "currency">;
};

export const getMemberships = cache(async (): Promise<Membership[]> => {
  const profile = await getCurrentProfile();
  if (!profile) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("business_members")
    .select("role, business:businesses!inner(id, name, slug, logo_url, status, timezone, currency)")
    .eq("user_id", profile.id)
    .order("created_at");
  return (data ?? []) as Membership[];
});

export type BusinessContext = {
  profile: Profile;
  role: MemberRole;
  isManager: boolean;
  business: Business;
  memberships: Membership[];
};

/**
 * Resolve the business the user is currently managing (cookie-selected, else
 * their first membership). Redirects to onboarding when they have none.
 */
export const requireBusiness = cache(async (): Promise<BusinessContext> => {
  const profile = await requireUser("/dashboard");
  const memberships = await getMemberships();
  if (memberships.length === 0) redirect("/onboarding");

  const selected = (await cookies()).get(ACTIVE_BUSINESS_COOKIE)?.value;
  const membership = memberships.find((m) => m.business.id === selected) ?? memberships[0];

  const supabase = await createClient();
  const { data: business } = await supabase.from("businesses").select("*").eq("id", membership.business.id).single();
  if (!business) redirect("/onboarding");

  return {
    profile,
    role: membership.role,
    isManager: membership.role === "owner" || membership.role === "manager",
    business,
    memberships,
  };
});

/**
 * For server actions: confirm the caller manages `businessId`. The database
 * re-checks this through RLS, so this is defence in depth and a friendlier
 * error message.
 */
export async function assertManager(businessId: string) {
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_active) return null;
  const memberships = await getMemberships();
  const m = memberships.find((x) => x.business.id === businessId);
  if (!m || (m.role !== "owner" && m.role !== "manager")) return null;
  return { profile, membership: m };
}

export async function assertMember(businessId: string) {
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_active) return null;
  const memberships = await getMemberships();
  const m = memberships.find((x) => x.business.id === businessId);
  return m ? { profile, membership: m } : null;
}
