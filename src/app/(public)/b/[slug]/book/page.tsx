import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { io } from "next/cache";
import { ArrowLeft } from "lucide-react";
import { BookingWizard } from "@/components/booking/booking-wizard";
import { BusinessLogo } from "@/components/business/business-cover";
import { brandStyle } from "@/lib/constants";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentProfile } from "@/lib/auth";
import { getBusinessBySlug } from "@/lib/queries/public";
import { todayInZone } from "@/lib/format";

type Props = PageProps<"/b/[slug]/book">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const b = await getBusinessBySlug(slug);
  if (!b) notFound();
  return { title: `Reservar · ${b.name}` };
}

export default function BookPage({ params, searchParams }: Props) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <Suspense fallback={<BookingSkeleton />}>
        <Booking params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Booking({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const [b, profile] = await Promise.all([getBusinessBySlug(slug), getCurrentProfile()]);
  if (!b) notFound();
  await io(); // "today" must be computed per request
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const address = [b.address_line, b.city, b.region].filter(Boolean).join(", ");

  return (
    <div data-brand={b.brand_color ? "" : undefined} style={brandStyle(b.brand_color)}>
      <Link href={`/b/${b.slug}`} className="mb-6 inline-flex items-center gap-3 rounded-xl focus-ring">
        <ArrowLeft className="size-4 text-secondary-foreground" />
        <BusinessLogo name={b.name} src={b.logo_url} color={b.brand_color} size="sm" />
        <span>
          <span className="block text-footnote text-muted-foreground">Reservando en</span>
          <span className="block text-headline">{b.name}</span>
        </span>
      </Link>
      <BookingWizard
        business={{
          id: b.id,
          slug: b.slug,
          name: b.name,
          timezone: b.timezone,
          currency: b.currency,
          address,
          allowAnyProfessional: b.settings?.allow_any_professional ?? true,
          allowGuestBooking: b.settings?.allow_guest_booking ?? true,
          maxAdvanceDays: b.settings?.max_advance_days ?? 60,
          cancellationWindowHours: b.settings?.cancellation_window_hours ?? 24,
          policyText: b.settings?.booking_policy_text ?? "",
        }}
        services={b.services.map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description,
          category: s.category,
          price_cents: s.price_cents,
          duration_minutes: s.duration_minutes,
        }))}
        employees={b.employees.map((e) => ({
          id: e.id,
          full_name: e.full_name,
          title: e.title,
          avatar_url: e.avatar_url,
          color: e.color,
          service_ids: e.service_ids,
        }))}
        today={todayInZone(b.timezone)}
        initial={{ serviceId: str(sp.service), employeeId: str(sp.employee), date: str(sp.date), slot: str(sp.slot) }}
        user={profile ? { name: profile.full_name || profile.email, email: profile.email } : null}
      />
    </div>
  );
}

function BookingSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
      <div className="grid gap-4">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-2" />
        <Skeleton className="h-[420px] rounded-3xl" />
      </div>
      <Skeleton className="hidden h-80 rounded-3xl lg:block" />
    </div>
  );
}
