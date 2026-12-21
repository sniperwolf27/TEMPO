import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { io } from "next/cache";
import { CalendarPlus, Globe, Mail, MapPin, Phone } from "lucide-react";
import { BusinessCover, BusinessLogo } from "@/components/business/business-cover";
import { HoursList } from "@/components/business/hours-list";
import { ServiceList } from "@/components/business/service-list";
import { CategoryIcon } from "@/components/category-icon";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getBusinessBySlug } from "@/lib/queries/public";
import { tzAbbreviation } from "@/lib/format";

export async function generateMetadata({ params }: PageProps<"/b/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const business = await getBusinessBySlug(slug);
  if (!business) notFound();
  return { title: business.name, description: business.tagline || business.description.slice(0, 160) };
}

export default function BusinessPage({ params }: PageProps<"/b/[slug]">) {
  return (
    <Suspense fallback={<BusinessSkeleton />}>
      <BusinessView params={params} />
    </Suspense>
  );
}

async function BusinessView({ params }: { params: PageProps<"/b/[slug]">["params"] }) {
  const { slug } = await params;
  const b = await getBusinessBySlug(slug);
  if (!b) notFound();
  await io(); // time-zone abbreviation depends on the current date (DST)

  const address = [b.address_line, b.city, [b.region, b.postal_code].filter(Boolean).join(" "), b.country].filter(Boolean).join(", ");
  const policy = b.settings;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 pb-28 sm:px-6 sm:pt-8 lg:px-8">
      <div className="relative h-44 overflow-hidden rounded-3xl sm:h-64">
        <BusinessCover name={b.name} src={b.cover_url} icon={b.category?.icon} />
      </div>
      <div className="relative -mt-10 flex flex-col gap-4 px-2 sm:-mt-12 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div className="flex items-end gap-4">
          <BusinessLogo name={b.name} src={b.logo_url} size="lg" className="shadow-popover ring-4 ring-background" />
          <div className="pb-1">
            <h1 className="text-title-1">{b.name}</h1>
          </div>
        </div>
        <Button asChild size="lg" className="hidden sm:inline-flex">
          <Link href={`/b/${b.slug}/book`}>
            <CalendarPlus /> Reservar cita
          </Link>
        </Button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 px-2 sm:px-6">
        {b.category && (
          <Link href={`/businesses?category=${b.category.slug}`} className="rounded-full focus-ring">
            <Badge tone="neutral">
              <CategoryIcon name={b.category.icon} /> {b.category.name}
            </Badge>
          </Link>
        )}
        {b.tagline && <p className="text-[1.0625rem] text-secondary-foreground">{b.tagline}</p>}
      </div>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[1fr_340px]">
        <div className="grid min-w-0 gap-12">
          <section aria-labelledby="services">
            <h2 id="services" className="mb-4 text-title-2">Servicios</h2>
            {b.services.length ? (
              <ServiceList services={b.services} slug={b.slug} currency={b.currency} />
            ) : (
              <p className="text-callout text-muted-foreground">Este negocio aún no ha publicado servicios.</p>
            )}
          </section>

          {b.employees.length > 0 && (
            <section aria-labelledby="team">
              <h2 id="team" className="mb-4 text-title-2">Equipo</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {b.employees.map((e) => (
                  <div key={e.id} className="flex gap-3.5 rounded-2xl border border-border-subtle bg-surface p-4 shadow-card">
                    <Avatar name={e.full_name} src={e.avatar_url} color={e.color} size="lg" />
                    <div className="min-w-0">
                      <div className="text-headline">{e.full_name}</div>
                      {e.title && <div className="text-subhead text-secondary-foreground">{e.title}</div>}
                      {e.bio && <p className="mt-1.5 line-clamp-3 text-footnote text-muted-foreground">{e.bio}</p>}
                      <Link
                        href={`/b/${b.slug}/book?employee=${e.id}`}
                        className="mt-2 inline-block text-subhead font-medium text-primary hover:underline"
                      >
                        Reservar con {/^(Dr|Dra)\.$/.test(e.full_name.split(" ")[0]) ? e.full_name : e.full_name.split(" ")[0]}
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {b.description && (
            <section aria-labelledby="about">
              <h2 id="about" className="mb-3 text-title-2">Acerca de</h2>
              <p className="max-w-prose text-body whitespace-pre-line text-secondary-foreground">{b.description}</p>
            </section>
          )}
        </div>

        <aside className="grid content-start gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Horario</CardTitle>
              <span className="text-footnote text-muted-foreground">{tzAbbreviation(b.timezone)}</span>
            </CardHeader>
            <CardContent>
              <HoursList hours={b.hours} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Ubicación y contacto</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-callout">
              {address && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex gap-2.5 hover:text-primary"
                >
                  <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> {address}
                </a>
              )}
              {b.phone && (
                <a href={`tel:${b.phone.replace(/\s/g, "")}`} className="flex gap-2.5 hover:text-primary">
                  <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> {b.phone}
                </a>
              )}
              {b.email && (
                <a href={`mailto:${b.email}`} className="flex gap-2.5 break-all hover:text-primary">
                  <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> {b.email}
                </a>
              )}
              {b.website && (
                <a href={b.website} target="_blank" rel="noreferrer" className="flex gap-2.5 break-all hover:text-primary">
                  <Globe className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> {b.website.replace(/^https?:\/\//, "")}
                </a>
              )}
            </CardContent>
          </Card>
          {policy && (
            <Card>
              <CardHeader>
                <CardTitle>Política de reservas</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 text-subhead text-secondary-foreground">
                {policy.booking_policy_text && <p>{policy.booking_policy_text}</p>}
                <p>
                  Cancelación gratuita hasta {policy.cancellation_window_hours} horas antes de tu cita. Puedes cambiarla hasta{" "}
                  {policy.reschedule_window_hours} horas antes.
                </p>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>

      <div className="glass fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle p-3 sm:hidden">
        <Button asChild size="lg" className="w-full">
          <Link href={`/b/${b.slug}/book`}>
            <CalendarPlus /> Reservar cita
          </Link>
        </Button>
      </div>
    </div>
  );
}

function BusinessSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 sm:pt-8 lg:px-8">
      <Skeleton className="h-44 rounded-3xl sm:h-64" />
      <div className="mt-6 flex items-end gap-4 px-2 sm:px-6">
        <Skeleton className="size-20 rounded-[22px]" />
        <div className="grid gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-7 w-64" />
        </div>
      </div>
      <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
