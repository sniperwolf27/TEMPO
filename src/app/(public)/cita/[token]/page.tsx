import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarClock, Clock, MapPin, Phone, Shuffle } from "lucide-react";
import { GuestAppointmentActions } from "@/components/booking/guest-appointment-actions";
import { ReviewForm } from "@/components/booking/review-form";
import { AddToCalendarButton } from "@/components/booking/add-to-calendar";
import { calendarFileUrl } from "@/lib/calendar-link";
import { BusinessLogo } from "@/components/business/business-cover";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { asUser } from "@/lib/db";
import { capitalize, formatInZone, formatPrice, tzAbbreviation } from "@/lib/format";
import { brandStyle, type AppointmentStatus } from "@/lib/constants";
import { requestTime } from "@/lib/clock";
import { WhatsAppIcon } from "@/components/brand-icons";

// A private link: keep it out of search engines and referrers.
export const metadata: Metadata = { title: "Tu cita", robots: { index: false, follow: false }, referrer: "no-referrer" };

type GuestAppointment = {
  id: string;
  status: AppointmentStatus;
  starts_at: string;
  ends_at: string;
  service_id: string;
  employee_id: string;
  service_name: string;
  price_cents: number;
  currency: string;
  customer_notes: string;
  cancellation_reason: string | null;
  is_flexible: boolean;
  customer_name: string;
  review: { rating: number; comment: string } | null;
  employee_name: string | null;
  business: {
    id: string;
    name: string;
    slug: string;
    timezone: string;
    logo_url: string | null;
    address_line: string;
    city: string;
    region: string;
    phone: string | null;
    whatsapp: string | null;
    brand_color: string | null;
    cancellation_window_hours: number;
    reschedule_window_hours: number;
  };
};

export default function GuestAppointmentPage({ params, searchParams }: PageProps<"/cita/[token]">) {
  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:py-12">
      <Suspense fallback={<Skeleton className="h-96 rounded-3xl" />}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ params, searchParams }: Pick<PageProps<"/cita/[token]">, "params" | "searchParams">) {
  const { token } = await params;
  const rating = Number((await searchParams).valorar);
  if (!/^[0-9a-f]{48}$/.test(token)) notFound();
  const [row] = await asUser(null, (tx) => tx<{ data: GuestAppointment | null }[]>`select public.guest_appointment(${token}) as data`);
  const a = row?.data;
  if (!a) notFound();
  const tz = a.business.timezone;
  const now = requestTime();
  const startsMs = new Date(a.starts_at).getTime();
  const upcoming = (a.status === "pending" || a.status === "confirmed") && startsMs > now;
  const hoursLeft = (startsMs - now) / 3_600_000;
  const address = [a.business.address_line, a.business.city, a.business.region].filter(Boolean).join(", ");

  return (
    <div data-brand={a.business.brand_color ? "" : undefined} style={brandStyle(a.business.brand_color)} className="rounded-3xl border border-border-subtle bg-surface p-6 shadow-card sm:p-8">
      <Link href={`/b/${a.business.slug}`} className="flex items-center gap-3">
        <BusinessLogo name={a.business.name} src={a.business.logo_url} color={a.business.brand_color} size="sm" />
        <span className="text-headline">{a.business.name}</span>
      </Link>
      <div className="mt-6 flex items-start justify-between gap-3">
        <div>
          <p className="text-subhead text-secondary-foreground">Hola, {a.customer_name.split(" ")[0]}</p>
          <h1 className="mt-1 text-title-2">{a.service_name}</h1>
        </div>
        <StatusBadge status={a.status} />
      </div>

      <dl className="mt-5 grid gap-3 text-callout">
        <div className="flex gap-3">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div>
            <dt className="sr-only">Fecha</dt>
            <dd className="font-medium">{capitalize(formatInZone(a.starts_at, tz, "EEEE d 'de' MMMM"))}</dd>
            <dd className="text-secondary-foreground">
              {formatInZone(a.starts_at, tz, "h:mm a")} – {formatInZone(a.ends_at, tz, "h:mm a")} {tzAbbreviation(tz, new Date(a.starts_at))}
              {a.employee_name ? ` · con ${a.employee_name}` : ""}
            </dd>
          </div>
        </div>
        <div className="flex gap-3">
          <Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <dd>{formatPrice(a.price_cents, a.currency)} · se paga en el negocio</dd>
        </div>
        {address && (
          <div className="flex gap-3">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <a className="text-primary hover:underline" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer">
              {address}
            </a>
          </div>
        )}
        {a.business.whatsapp && (
          <div className="flex gap-3">
            <WhatsAppIcon className="mt-0.5 size-4 shrink-0" style={{ color: "#25D366" }} />
            <a className="text-primary hover:underline" href={`https://wa.me/${a.business.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
              Escribir por WhatsApp
            </a>
          </div>
        )}
        {a.business.phone && (
          <div className="flex gap-3">
            <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <a className="text-primary hover:underline" href={`tel:${a.business.phone.replace(/\s/g, "")}`}>{a.business.phone}</a>
          </div>
        )}
        {a.is_flexible && (
          <div className="flex gap-3">
            <Shuffle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <dd className="text-secondary-foreground">Horario flexible: el negocio puede moverla si lo necesita.</dd>
          </div>
        )}
      </dl>

      {a.status === "cancelled" && a.cancellation_reason && (
        <p className="mt-5 rounded-xl bg-fill/60 px-4 py-3 text-subhead">Motivo de cancelación: {a.cancellation_reason}</p>
      )}

      {a.status === "completed" && (
        <ReviewForm token={token} existing={a.review} initialRating={rating >= 1 && rating <= 5 ? rating : 0} businessName={a.business.name} />
      )}

      {upcoming && (
        <AddToCalendarButton
          className="mt-6 w-full"
          size="xl"
          icsUrl={calendarFileUrl(a.id)}
          event={{
            title: `${a.service_name} — ${a.business.name}`,
            start: a.starts_at,
            end: a.ends_at,
            location: address || undefined,
            details: a.employee_name ? `Con ${a.employee_name}` : undefined,
          }}
        />
      )}
      {upcoming ? (
        <GuestAppointmentActions
          token={token}
          appointment={{
            id: a.id,
            businessId: a.business.id,
            serviceId: a.service_id,
            employeeId: a.employee_id,
            timezone: tz,
            serviceName: a.service_name,
            employeeName: a.employee_name ?? "",
          }}
          canReschedule={hoursLeft >= a.business.reschedule_window_hours}
          canCancel={hoursLeft >= a.business.cancellation_window_hours}
          windows={{ reschedule: a.business.reschedule_window_hours, cancel: a.business.cancellation_window_hours }}
        />
      ) : (
        <Link
          href={`/b/${a.business.slug}/book?service=${a.service_id}`}
          className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-full bg-primary text-body font-medium text-primary-foreground"
        >
          Reservar de nuevo
        </Link>
      )}
    </div>
  );
}
