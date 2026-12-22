import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CalendarPlus, Clock, Tag } from "lucide-react";
import { BusinessLogo } from "@/components/business/business-cover";
import { brandStyle } from "@/lib/constants";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getBusinessBySlug } from "@/lib/queries/public";
import { formatDuration, formatPrice } from "@/lib/format";

type Props = PageProps<"/b/[slug]/services/[serviceId]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, serviceId } = await params;
  const b = await getBusinessBySlug(slug);
  const s = b?.services.find((x) => x.id === serviceId);
  if (!s || !b) notFound();
  return { title: `${s.name} · ${b.name}` };
}

export default function ServicePage({ params }: Props) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl px-4 py-10"><Skeleton className="h-96 rounded-3xl" /></div>}>
      <ServiceView params={params} />
    </Suspense>
  );
}

async function ServiceView({ params }: { params: Props["params"] }) {
  const { slug, serviceId } = await params;
  const b = await getBusinessBySlug(slug);
  const s = b?.services.find((x) => x.id === serviceId);
  if (!b || !s) notFound();
  const pros = b.employees.filter((e) => e.service_ids.includes(s.id));

  return (
    <div data-brand={b.brand_color ? "" : undefined} style={brandStyle(b.brand_color)} className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <Link href={`/b/${b.slug}`} className="inline-flex items-center gap-1.5 text-subhead text-secondary-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {b.name}
      </Link>
      <div className="mt-6 rounded-3xl border border-border-subtle bg-surface p-6 shadow-card sm:p-10">
        <div className="flex items-center gap-3">
          <BusinessLogo name={b.name} src={b.logo_url} color={b.brand_color} size="sm" />
          <span className="text-subhead text-secondary-foreground">{b.name}</span>
        </div>
        <h1 className="mt-5 text-large-title">{s.name}</h1>
        <div className="mt-4 flex flex-wrap gap-4 text-callout text-secondary-foreground">
          <span className="inline-flex items-center gap-1.5"><Clock className="size-4" /> {formatDuration(s.duration_minutes)}</span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-foreground"><Tag className="size-4 text-secondary-foreground" /> {formatPrice(s.price_cents, b.currency)}</span>
          {s.category && <span>{s.category}</span>}
        </div>
        {s.description && <p className="mt-6 text-body whitespace-pre-line text-secondary-foreground">{s.description}</p>}
        <Button asChild size="xl" className="mt-8 w-full sm:w-auto">
          <Link href={`/b/${b.slug}/book?service=${s.id}`}>
            <CalendarPlus /> Reservar este servicio
          </Link>
        </Button>
      </div>

      <h2 className="mt-12 mb-4 text-title-3">Quién ofrece este servicio</h2>
      {pros.length === 0 ? (
        <p className="text-callout text-muted-foreground">Por ahora no hay profesionales asignados a este servicio.</p>
      ) : (
        <ul className="divide-y divide-border-subtle rounded-2xl border border-border-subtle bg-surface shadow-card">
          {pros.map((e) => (
            <li key={e.id} className="flex items-center gap-3.5 px-5 py-4">
              <Avatar name={e.full_name} src={e.avatar_url} color={e.color} />
              <div className="min-w-0 flex-1">
                <div className="text-headline">{e.full_name}</div>
                <div className="text-subhead text-secondary-foreground">{e.title}</div>
              </div>
              <Button asChild size="sm" variant="tinted">
                <Link href={`/b/${b.slug}/book?service=${s.id}&employee=${e.id}`}>Reservar</Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
