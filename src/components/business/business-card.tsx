import Link from "next/link";
import { MapPin, Star } from "lucide-react";
import type { BusinessCard as BusinessCardData } from "@/lib/queries/public";
import { formatNumber, formatPrice } from "@/lib/format";
import { BusinessCover, BusinessLogo } from "./business-cover";

export function BusinessCard({ business }: { business: BusinessCardData }) {
  return (
    <Link
      href={`/b/${business.slug}`}
      className="group block overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-popover focus-ring"
    >
      <div className="relative aspect-[16/9] overflow-hidden">
        <BusinessCover
          name={business.name}
          src={business.cover_url}
          color={business.brand_color}
          className="transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>
      <div className="flex gap-3 p-4">
        <BusinessLogo name={business.name} src={business.logo_url} color={business.brand_color} size="sm" className="relative -mt-9 size-12 shadow-card ring-2 ring-surface" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate text-headline">{business.name}</h3>
            {business.rating_total > 0 && (
              <span className="inline-flex shrink-0 items-center gap-0.5 text-footnote font-medium" aria-label={`${business.rating_average} de 5, ${business.rating_total} opiniones`}>
                <Star className="size-3.5 fill-warning-solid text-warning-solid" /> {formatNumber(business.rating_average ?? 0)}
              </span>
            )}
          </div>
          <p className="mt-0.5 line-clamp-1 text-subhead text-secondary-foreground">{business.tagline || business.category?.name}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-footnote text-muted-foreground">
            {business.city && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3" aria-hidden />
                {business.city}
                {business.region ? `, ${business.region}` : ""}
              </span>
            )}
            {business.category && <span>{business.category.name}</span>}
            {business.min_price_cents !== null && (
              <span>Desde {formatPrice(business.min_price_cents, business.currency)}</span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

export function BusinessCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
      <div className="aspect-[16/9] animate-shimmer bg-fill" />
      <div className="grid gap-2 p-4">
        <div className="h-4 w-2/3 animate-shimmer rounded bg-fill" />
        <div className="h-3 w-1/2 animate-shimmer rounded bg-fill" />
        <div className="h-3 w-1/3 animate-shimmer rounded bg-fill" />
      </div>
    </div>
  );
}
