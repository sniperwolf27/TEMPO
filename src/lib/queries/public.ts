import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import type { Tables } from "@/lib/supabase/database.types";

/**
 * Public catalog reads. These run with the anonymous role (RLS limits them to
 * active businesses) and are cached on the server for a few minutes. Business
 * mutations call updateTag("catalog") / updateTag(`business-${id}`).
 */

export type Category = Tables<"business_categories"> & { business_count: number };

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  const supabase = createPublicClient();
  const [{ data: categories, error }, { data: businesses }] = await Promise.all([
    supabase.from("business_categories").select("*").eq("is_active", true).order("sort_order"),
    supabase.from("businesses").select("category_id"),
  ]);
  if (error) throw error;
  return (categories ?? []).map((c) => ({
    ...c,
    business_count: (businesses ?? []).filter((b) => b.category_id === c.id).length,
  }));
}

export type BusinessCard = Pick<
  Tables<"businesses">,
  "id" | "slug" | "name" | "tagline" | "city" | "region" | "logo_url" | "cover_url" | "currency"
> & {
  category: Pick<Tables<"business_categories">, "name" | "slug" | "icon"> | null;
  service_count: number;
  min_price_cents: number | null;
};

const CARD_SELECT =
  "id, slug, name, tagline, city, region, logo_url, cover_url, currency, created_at, category:business_categories(name, slug, icon), services(price_cents, is_active)";

type CardRow = Omit<BusinessCard, "service_count" | "min_price_cents"> & {
  services: { price_cents: number; is_active: boolean }[];
};

function toCard(row: CardRow): BusinessCard {
  const active = row.services.filter((s) => s.is_active);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    city: row.city,
    region: row.region,
    logo_url: row.logo_url,
    cover_url: row.cover_url,
    currency: row.currency,
    category: row.category,
    service_count: active.length,
    min_price_cents: active.length ? Math.min(...active.map((s) => s.price_cents)) : null,
  };
}

export async function searchBusinesses({ q, category }: { q?: string; category?: string }): Promise<BusinessCard[]> {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  const supabase = createPublicClient();
  let query = supabase.from("businesses").select(CARD_SELECT).order("name");
  if (category) {
    const { data: cat } = await supabase.from("business_categories").select("id").eq("slug", category).maybeSingle();
    if (!cat) return [];
    query = query.eq("category_id", cat.id);
  }
  const term = q?.trim().replace(/[%_,()]/g, " ").slice(0, 80);
  if (term) {
    query = query.or(`name.ilike.%${term}%,tagline.ilike.%${term}%,city.ilike.%${term}%,description.ilike.%${term}%`);
  }
  const { data, error } = await query.limit(60);
  if (error) throw error;
  return (data as unknown as CardRow[]).map(toCard);
}

export async function getFeaturedBusinesses(limit = 6): Promise<BusinessCard[]> {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  const supabase = createPublicClient();
  const { data, error } = await supabase.from("businesses").select(CARD_SELECT).order("created_at").limit(limit);
  if (error) throw error;
  return (data as unknown as CardRow[]).map(toCard);
}

export type PublicService = Tables<"services">;
export type PublicEmployee = Pick<
  Tables<"employees">,
  "id" | "full_name" | "title" | "bio" | "avatar_url" | "color" | "sort_order"
> & { service_ids: string[]; weekdays: number[] };

export type PublicBusiness = Tables<"businesses"> & {
  category: Pick<Tables<"business_categories">, "name" | "slug" | "icon"> | null;
  settings: Tables<"business_settings"> | null;
  hours: Pick<Tables<"business_hours">, "weekday" | "opens_at" | "closes_at">[];
  services: PublicService[];
  employees: PublicEmployee[];
};

export async function getBusinessBySlug(slug: string): Promise<PublicBusiness | null> {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  const supabase = createPublicClient();
  const { data: business, error } = await supabase
    .from("businesses")
    .select("*, category:business_categories(name, slug, icon)")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!business) return null;
  cacheTag(`business-${business.id}`);

  const [settings, hours, services, employees, links, schedules] = await Promise.all([
    supabase.from("business_settings").select("*").eq("business_id", business.id).maybeSingle(),
    supabase.from("business_hours").select("weekday, opens_at, closes_at").eq("business_id", business.id).order("weekday"),
    supabase.from("services").select("*").eq("business_id", business.id).eq("is_active", true).order("sort_order").order("name"),
    supabase
      .from("employees")
      .select("id, full_name, title, bio, avatar_url, color, sort_order")
      .eq("business_id", business.id)
      .eq("is_active", true)
      .order("sort_order"),
    supabase.from("employee_services").select("employee_id, service_id").eq("business_id", business.id),
    supabase.from("employee_schedules").select("employee_id, weekday").eq("business_id", business.id),
  ]);

  return {
    ...business,
    settings: settings.data ?? null,
    hours: hours.data ?? [],
    services: services.data ?? [],
    employees: (employees.data ?? []).map((e) => ({
      ...e,
      service_ids: (links.data ?? []).filter((l) => l.employee_id === e.id).map((l) => l.service_id),
      weekdays: (schedules.data ?? []).filter((s) => s.employee_id === e.id).map((s) => s.weekday),
    })),
  };
}

export async function getPlatformPublicSettings() {
  "use cache";
  cacheTag("platform-settings");
  cacheLife("minutes");
  const supabase = createPublicClient();
  const { data } = await supabase.from("platform_settings").select("platform_name, support_email, allow_business_signup, require_business_approval").single();
  return data ?? { platform_name: "Tempo", support_email: "support@tempo.app", allow_business_signup: true, require_business_approval: true };
}
