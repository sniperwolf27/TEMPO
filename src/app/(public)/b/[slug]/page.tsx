import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { io } from "next/cache";
import { CalendarPlus, Globe, Mail, MapPin, Navigation, Phone, Star } from "lucide-react";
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
import { formatNumber, formatTimeOfDay, inZone, timeAgo, tzAbbreviation } from "@/lib/format";
import { brandStyle } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { InstagramIcon, WhatsAppIcon } from "@/components/brand-icons";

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
  const today = b.hours.find((h) => h.weekday === inZone(new Date(), b.timezone).getDay());
  const mapsUrl = address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : null;
  const whatsappUrl = b.whatsapp ? `https://wa.me/${b.whatsapp.replace(/\D/g, "")}` : null;

  return (
    <div data-brand={b.brand_color ? "" : undefined} style={brandStyle(b.brand_color)} className="mx-auto max-w-6xl px-4 pt-4 pb-28 sm:px-6 sm:pt-8 lg:px-8">
      <div className={b.cover_url ? "relative h-44 overflow-hidden rounded-3xl sm:h-64" : "relative h-32 overflow-hidden rounded-3xl sm:h-44"}>
        <BusinessCover name={b.name} src={b.cover_url} color={b.brand_color} />
      </div>
      <div className="relative -mt-10 flex flex-col gap-4 px-2 sm:-mt-12 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div className="flex items-end gap-4">
          <BusinessLogo name={b.name} src={b.logo_url} color={b.brand_color} size="lg" className="shadow-popover ring-4 ring-background" />
          <div className="min-w-0 pb-1">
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
        {b.rating.total > 0 && (
          <a href="#opiniones" className="inline-flex items-center gap-1 text-subhead hover:underline">
            <Star className="size-4 fill-warning-solid text-warning-solid" />
            <span className="font-semibold">{formatNumber(b.rating.average ?? 0)}</span>
            <span className="text-secondary-foreground">· {b.rating.total} {b.rating.total === 1 ? "opinión" : "opiniones"}</span>
          </a>
        )}
        {b.tagline && <p className="w-full text-[1.0625rem] text-secondary-foreground">{b.tagline}</p>}
      </div>
      <p className="mt-2 px-2 text-subhead sm:px-6">
        {today ? (
          <>
            <span className="font-medium text-success">Abierto hoy</span>{" "}
            <span className="text-secondary-foreground tabular">
              · {formatTimeOfDay(today.opens_at, b.timezone)} – {formatTimeOfDay(today.closes_at, b.timezone)}
            </span>
          </>
        ) : (
          <span className="text-secondary-foreground">Cerrado hoy</span>
        )}
      </p>

      {(whatsappUrl || b.instagram || mapsUrl || b.phone) && (
        <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-6 pb-1 sm:mx-0 sm:px-6">
          {whatsappUrl && (
            <QuickAction href={whatsappUrl} icon={<WhatsAppIcon style={{ color: "#25D366" }} />} label="WhatsApp" external />
          )}
          {b.instagram && (
            <QuickAction href={`https://instagram.com/${b.instagram}`} icon={<InstagramIcon style={{ color: "#E4405F" }} />} label="Instagram" external />
          )}
          {mapsUrl && <QuickAction href={mapsUrl} icon={<Navigation />} label="Cómo llegar" external />}
          {b.phone && <QuickAction href={`tel:${b.phone.replace(/\s/g, "")}`} icon={<Phone />} label="Llamar" />}
        </div>
      )}

      {b.photos.length > 0 && (
        <section aria-label="Fotos" className="mt-6">
          <div className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
            {b.photos.map((p, i) => (
              <a
                key={p.id}
                href={p.url}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  "relative block aspect-[4/3] w-[72%] shrink-0 snap-start overflow-hidden rounded-2xl bg-fill sm:w-auto",
                  i === 0 && "sm:col-span-2 sm:row-span-2 sm:aspect-auto",
                  i > 4 && "sm:hidden",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={`Foto ${i + 1} de ${b.name}`} loading={i > 1 ? "lazy" : undefined} className="size-full object-cover" />
              </a>
            ))}
          </div>
        </section>
      )}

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

          {b.reviews.length > 0 && (
            <section aria-labelledby="opiniones-title" id="opiniones" className="scroll-mt-24">
              <div className="mb-4 flex items-baseline gap-2">
                <h2 id="opiniones-title" className="text-title-2">Opiniones</h2>
                <span className="text-subhead text-secondary-foreground">
                  ★ {formatNumber(b.rating.average ?? 0)} · {b.rating.total}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {b.reviews.map((r) => (
                  <figure key={r.id} className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-card">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex gap-0.5" aria-label={`${r.rating} de 5`}>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star key={n} className={cn("size-3.5", n <= r.rating ? "fill-warning-solid text-warning-solid" : "text-border")} />
                        ))}
                      </span>
                      <span className="text-footnote text-muted-foreground">{timeAgo(r.created_at)}</span>
                    </div>
                    {r.comment && <blockquote className="mt-2 text-callout">“{r.comment}”</blockquote>}
                    <figcaption className="mt-2 text-footnote text-secondary-foreground">
                      {r.author_name} · {r.service_name}
                    </figcaption>
                  </figure>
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
              <HoursList hours={b.hours} timezone={b.timezone} />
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

function QuickAction({ href, icon, label, external }: { href: string; icon: React.ReactNode; label: string; external?: boolean }) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-surface px-4 text-subhead font-medium shadow-card ring-1 ring-border-subtle transition-colors hover:bg-fill/60 [&_svg]:size-4 [&_svg]:text-primary"
    >
      {icon}
      {label}
    </a>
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
