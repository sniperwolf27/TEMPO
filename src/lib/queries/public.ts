import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { asUser } from "@/lib/db";
import type { Tables } from "@/lib/database.types";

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
  const rows = await asUser(null, (tx) => tx<Category[]>`
    select c.*, (select count(*) from public.businesses b where b.category_id = c.id) as business_count
    from public.business_categories c
    where c.is_active
    order by c.sort_order, c.name`);
  return [...rows];
}

export type BusinessCard = Pick<
  Tables<"businesses">,
  "id" | "slug" | "name" | "tagline" | "city" | "region" | "logo_url" | "cover_url" | "currency" | "brand_color"
> & {
  category: Pick<Tables<"business_categories">, "name" | "slug" | "icon"> | null;
  service_count: number;
  rating_average: number | null;
  rating_total: number;
  min_price_cents: number | null;
};

/** Business card columns plus active-service stats; visibility comes from RLS. */
const CARD_COLUMNS = `
  b.id, b.slug, b.name, b.tagline, b.city, b.region, b.logo_url, b.cover_url, b.currency, b.brand_color,
  (select round(avg(r.rating)::numeric, 1) from public.reviews r where r.business_id = b.id and not r.is_hidden) as rating_average,
  (select count(*) from public.reviews r where r.business_id = b.id and not r.is_hidden)::int as rating_total,
  (select json_build_object('name', c.name, 'slug', c.slug, 'icon', c.icon)
     from public.business_categories c where c.id = b.category_id) as category,
  (select count(*) from public.services s where s.business_id = b.id and s.is_active) as service_count,
  (select min(s.price_cents) from public.services s where s.business_id = b.id and s.is_active) as min_price_cents`;

export async function searchBusinesses({ q, category }: { q?: string; category?: string }): Promise<BusinessCard[]> {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  const term = q?.trim().slice(0, 80);
  const pattern = term ? `%${term.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
  const rows = await asUser(null, (tx) => tx<BusinessCard[]>`
    select ${tx.unsafe(CARD_COLUMNS)}
    from public.businesses b
    where (${category ?? null}::text is null
           or b.category_id = (select id from public.business_categories where slug = ${category ?? null}))
      and (${pattern}::text is null
           or b.name ilike ${pattern} or b.tagline ilike ${pattern} or b.city ilike ${pattern} or b.description ilike ${pattern})
    order by b.name
    limit 60`);
  return [...rows];
}

export async function getFeaturedBusinesses(limit = 6): Promise<BusinessCard[]> {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  const rows = await asUser(null, (tx) => tx<BusinessCard[]>`
    select ${tx.unsafe(CARD_COLUMNS)} from public.businesses b order by b.created_at limit ${limit}`);
  return [...rows];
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
  photos: { id: string; url: string }[];
  rating: { average: number | null; total: number };
  reviews: { id: string; author_name: string; service_name: string; rating: number; comment: string; created_at: string }[];
};

export async function getBusinessBySlug(slug: string): Promise<PublicBusiness | null> {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  return asUser(null, async (tx) => {
    const [business] = await tx<(Tables<"businesses"> & { category: PublicBusiness["category"] })[]>`
      select b.*,
             (select json_build_object('name', c.name, 'slug', c.slug, 'icon', c.icon)
                from public.business_categories c where c.id = b.category_id) as category
      from public.businesses b where b.slug = ${slug}`;
    if (!business) return null;
    cacheTag(`business-${business.id}`);

    const [settings] = await tx<Tables<"business_settings">[]>`select * from public.business_settings where business_id = ${business.id}`;
    const hours = await tx<PublicBusiness["hours"]>`
      select weekday, opens_at, closes_at from public.business_hours where business_id = ${business.id} order by weekday`;
    const services = await tx<PublicService[]>`
      select * from public.services where business_id = ${business.id} and is_active order by sort_order, name`;
    const employees = await tx<PublicEmployee[]>`
      select e.id, e.full_name, e.title, e.bio, e.avatar_url, e.color, e.sort_order,
             coalesce((select array_agg(es.service_id) from public.employee_services es where es.employee_id = e.id), '{}') as service_ids,
             coalesce((select array_agg(distinct sc.weekday) from public.employee_schedules sc where sc.employee_id = e.id), '{}') as weekdays
      from public.employees e
      where e.business_id = ${business.id} and e.is_active
      order by e.sort_order`;

    const photos = await tx<PublicBusiness["photos"]>`
      select id, url from public.business_photos where business_id = ${business.id} order by sort_order, created_at`;
    const [rating] = await tx<PublicBusiness["rating"][]>`select * from public.business_rating(${business.id})`;
    const reviews = await tx<PublicBusiness["reviews"]>`
      select id, author_name, service_name, rating, comment, created_at from public.reviews
      where business_id = ${business.id} and not is_hidden
      order by (comment <> '') desc, created_at desc limit 6`;

    return {
      ...business,
      settings: settings ?? null,
      hours: [...hours],
      services: [...services],
      employees: [...employees],
      photos: [...photos],
      rating: rating ?? { average: null, total: 0 },
      reviews: [...reviews],
    };
  });
}

export type PlatformPublicSettings = {
  platform_name: string;
  support_email: string;
  allow_business_signup: boolean;
  require_business_approval: boolean;
  plan_price: string;
  plan_period: string;
  plan_note: string;
  sales_whatsapp: string;
};

export async function getPlatformPublicSettings(): Promise<PlatformPublicSettings> {
  "use cache";
  cacheTag("platform-settings");
  cacheLife("minutes");
  const [data] = await asUser(null, (tx) => tx<PlatformPublicSettings[]>`
    select platform_name, support_email, allow_business_signup, require_business_approval,
           plan_price, plan_period, plan_note, sales_whatsapp
    from public.platform_settings limit 1`);
  return (
    data ?? {
      platform_name: "Tempo",
      support_email: "support@tempo.app",
      allow_business_signup: true,
      require_business_approval: true,
      plan_price: "",
      plan_period: "al mes",
      plan_note: "",
      sales_whatsapp: "",
    }
  );
}
