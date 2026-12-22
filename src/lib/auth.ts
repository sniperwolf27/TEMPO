import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { asUser, type Tx } from "@/lib/db";
import type { Tables } from "@/lib/database.types";
import { getSessionUserId } from "@/lib/session";

export type Profile = Tables<"profiles">;
export type Business = Tables<"businesses">;
export type MemberRole = Tables<"business_members">["role"];

export const ACTIVE_BUSINESS_COOKIE = "tempo_business";

/**
 * The verified current user's profile, or null. Deduplicated per request.
 * Identity comes from the signed session cookie, never from client input.
 */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const [profile] = await asUser(userId, (tx) => tx<Profile[]>`select * from public.profiles where id = ${userId}`);
  return profile ?? null;
});

/**
 * Run queries as the current visitor (anonymous when signed out or
 * deactivated), so Row Level Security applies exactly as for any caller.
 */
export async function db<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  // A deactivated account keeps no access, even with a valid session cookie.
  const profile = await getCurrentProfile();
  return asUser(profile?.is_active ? profile.id : null, fn);
}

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
  return asUser(profile.id, (tx) => tx<Membership[]>`
    select m.role,
           json_build_object('id', b.id, 'name', b.name, 'slug', b.slug, 'logo_url', b.logo_url,
                             'status', b.status, 'timezone', b.timezone, 'currency', b.currency) as business
    from public.business_members m
    join public.businesses b on b.id = m.business_id
    where m.user_id = ${profile.id}
    order by m.created_at`);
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

  const [business] = await asUser(profile.id, (tx) => tx<Business[]>`select * from public.businesses where id = ${membership.business.id}`);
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
