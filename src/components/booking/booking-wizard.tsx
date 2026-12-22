"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { addDays, parseISO } from "date-fns";
import {
  ArrowLeft,
  CalendarCheck2,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock,
  Hourglass,
  MapPin,
  RefreshCw,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { bookAppointment, bookAppointmentAsGuest, type BookedAppointment } from "@/actions/appointments";
import { MonthCalendar } from "@/components/booking/month-calendar";
import { TimeSlots } from "@/components/booking/time-slots";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useKeyedRequest } from "@/hooks/use-keyed-request";
import { fetchAvailableDays, fetchSlots, type Slot } from "@/lib/availability";
import { capitalize, format, formatDuration, formatInZone, formatPrice, tzAbbreviation } from "@/lib/format";
import { buildIcs, downloadIcs } from "@/lib/ics";
import { cn } from "@/lib/utils";

type Service = {
  id: string;
  name: string;
  description: string;
  category: string;
  price_cents: number;
  duration_minutes: number;
};
type Employee = { id: string; full_name: string; title: string; avatar_url: string | null; color: string; service_ids: string[] };

export type WizardBusiness = {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  currency: string;
  address: string;
  allowAnyProfessional: boolean;
  allowGuestBooking: boolean;
  maxAdvanceDays: number;
  cancellationWindowHours: number;
  policyText: string;
};

type Step = "service" | "professional" | "date" | "time" | "review" | "done";
const STEPS: { id: Exclude<Step, "done">; label: string }[] = [
  { id: "service", label: "Servicio" },
  { id: "professional", label: "Profesional" },
  { id: "date", label: "Fecha" },
  { id: "time", label: "Hora" },
  { id: "review", label: "Confirmar" },
];
const ANY = "any";

export function BookingWizard({
  business,
  services,
  employees,
  today,
  initial,
  user,
}: {
  business: WizardBusiness;
  services: Service[];
  employees: Employee[];
  today: string;
  initial: { serviceId?: string; employeeId?: string; date?: string; slot?: string };
  user: { name: string; email: string } | null;
}) {
  const tz = business.timezone;

  // ----- selection state, initialised from the URL (deep links / after sign-in)
  const initialService = services.find((s) => s.id === initial.serviceId) ?? null;
  const initialEmployee =
    initial.employeeId === ANY && business.allowAnyProfessional
      ? ANY
      : (employees.find((e) => e.id === initial.employeeId && (!initialService || e.service_ids.includes(initialService.id)))?.id ?? null);

  const [serviceId, setServiceId] = useState<string | null>(initialService?.id ?? null);
  const [employeeId, setEmployeeId] = useState<string | null>(initialEmployee);
  const [date, setDate] = useState<string | null>(initialService && initialEmployee && initial.date ? initial.date : null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [pendingSlot, setPendingSlot] = useState<string | null>(date ? (initial.slot ?? null) : null);
  const [step, setStep] = useState<Step>(() => {
    if (!initialService) return "service";
    if (!initialEmployee) return "professional";
    if (!date) return "date";
    return "time";
  });
  const [notes, setNotes] = useState("");
  const [flexible, setFlexible] = useState(false);
  const [guest, setGuest] = useState({ fullName: "", phone: "", email: "" });
  const [guestErrors, setGuestErrors] = useState<Record<string, string | undefined>>({});
  const [booked, setBooked] = useState<BookedAppointment | null>(null);
  const [submitting, startSubmit] = useTransition();

  const service = services.find((s) => s.id === serviceId) ?? null;
  const employee = employees.find((e) => e.id === employeeId) ?? null;
  const qualified = useMemo(() => (service ? employees.filter((e) => e.service_ids.includes(service.id)) : []), [employees, service]);
  // If a professional was chosen first (from "Book with …"), only show their services.
  const visibleServices = useMemo(
    () => (initialEmployee && initialEmployee !== ANY && !serviceId ? services.filter((s) => employees.find((e) => e.id === initialEmployee)?.service_ids.includes(s.id)) : services),
    [services, employees, initialEmployee, serviceId],
  );

  // Keep the URL in sync so the booking can be shared or resumed after sign-in.
  const currentHref = useMemo(() => {
    const p = new URLSearchParams();
    if (serviceId) p.set("service", serviceId);
    if (employeeId) p.set("employee", employeeId);
    if (date) p.set("date", date);
    if (slot) p.set("slot", slot.start);
    const q = p.toString();
    return `/b/${business.slug}/book${q ? `?${q}` : ""}`;
  }, [business.slug, serviceId, employeeId, date, slot]);
  useEffect(() => {
    if (step !== "done") window.history.replaceState(null, "", currentHref);
  }, [currentHref, step]);

  // ----- availability: month overview
  const maxDate = format(addDays(parseISO(today), business.maxAdvanceDays), "yyyy-MM-dd");
  const [month, setMonth] = useState((date ?? today).slice(0, 7));
  const [reloadKey, setReloadKey] = useState(0);
  const apiEmployee = employeeId === ANY ? null : employeeId;

  const daysRange = useMemo(() => {
    const monthStart = `${month}-01`;
    const from = monthStart < today ? today : monthStart;
    const end = format(new Date(parseISO(monthStart).getFullYear(), parseISO(monthStart).getMonth() + 1, 0), "yyyy-MM-dd");
    const last = end > maxDate ? maxDate : end;
    const count = from > last ? 0 : Math.round((parseISO(last).getTime() - parseISO(from).getTime()) / 86400000) + 1;
    return { from, count };
  }, [month, today, maxDate]);
  const daysKey =
    serviceId && employeeId && (step === "date" || step === "time")
      ? [serviceId, employeeId, daysRange.from, daysRange.count, reloadKey].join("|")
      : null;
  const daysRequest = useKeyedRequest(daysKey, () =>
    daysRange.count === 0
      ? Promise.resolve({} as Record<string, number>)
      : fetchAvailableDays({ businessId: business.id, serviceId: serviceId!, from: daysRange.from, days: daysRange.count, employeeId: apiEmployee }),
  );
  const days = daysRequest.data ?? null;
  const daysLoading = daysRequest.loading;
  const daysError = daysRequest.error ? "No pudimos cargar la disponibilidad." : null;

  // ----- availability: slots for the chosen day
  const slotsKey = serviceId && employeeId && date && step === "time" ? [serviceId, employeeId, date, reloadKey].join("|") : null;
  const slotsRequest = useKeyedRequest(
    slotsKey,
    () => fetchSlots({ businessId: business.id, serviceId: serviceId!, date: date!, employeeId: apiEmployee }),
    (s) => {
      if (!pendingSlot) return;
      const match = s.find((x) => x.start === new Date(pendingSlot).toISOString());
      if (match) {
        setSlot(match);
        setStep("review");
      }
      setPendingSlot(null);
    },
  );
  const slots = slotsRequest.loading ? null : (slotsRequest.data ?? null);
  const slotsError = slotsRequest.error ? "No pudimos cargar los horarios de este día." : null;

  // ----- navigation helpers
  const chooseService = (id: string) => {
    setServiceId(id);
    setDate(null);
    setSlot(null);
    const pros = employees.filter((e) => e.service_ids.includes(id));
    if (employeeId && employeeId !== ANY && pros.some((e) => e.id === employeeId)) {
      setStep("date");
    } else if (pros.length === 1 && !business.allowAnyProfessional) {
      setEmployeeId(pros[0].id);
      setStep("date");
    } else {
      setEmployeeId(null);
      setStep("professional");
    }
  };
  const chooseEmployee = (id: string) => {
    setEmployeeId(id);
    setDate(null);
    setSlot(null);
    setStep("date");
  };
  const chooseDate = (d: string) => {
    setDate(d);
    setSlot(null);
    setStep("time");
  };
  const chooseSlot = (s: Slot) => {
    setSlot(s);
    setStep("review");
  };
  const back = useCallback(() => {
    const order: Step[] = ["service", "professional", "date", "time", "review"];
    const i = order.indexOf(step);
    if (i > 0) setStep(order[i - 1]);
  }, [step]);

  const confirm = () =>
    startSubmit(async () => {
      if (!service || !slot || !employeeId) return;
      const booking = {
        businessId: business.id,
        serviceId: service.id,
        employeeId: employeeId === ANY ? null : employeeId,
        startsAt: slot.start,
        notes,
        flexible,
      };
      setGuestErrors({});
      const result = user ? await bookAppointment(booking) : await bookAppointmentAsGuest({ ...booking, ...guest });
      if (result.ok && result.data) {
        setBooked(result.data);
        setStep("done");
        window.history.replaceState(null, "", `/b/${business.slug}/book`);
        return;
      }
      if (!result.ok) {
        if (result.fieldErrors) {
          setGuestErrors(Object.fromEntries(Object.entries(result.fieldErrors).map(([k, v]) => [k, v?.[0]])));
        }
        toast.error(result.error);
        if (result.code === "slot_unavailable") {
          setSlot(null);
          setStep("time");
          setReloadKey((k) => k + 1);
        }
      }
    });

  const stepIndex = STEPS.findIndex((s) => s.id === step);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  if (step === "done" && booked && service) {
    return <Confirmation business={business} service={service} booked={booked} />;
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px] lg:gap-8">
      <div className="min-w-0">
        {/* Progress */}
        <nav aria-label="Progreso de la reserva" className="mb-6">
          <ol className="flex items-center gap-1.5">
            {STEPS.map((s, i) => (
              <li key={s.id} className="flex flex-1 flex-col gap-1.5">
                <span
                  className={cn(
                    "h-1 rounded-full transition-colors duration-300",
                    i <= stepIndex ? "bg-primary" : "bg-fill-hover",
                  )}
                />
                <span
                  className={cn(
                    "hidden text-footnote sm:block",
                    i === stepIndex ? "font-semibold text-foreground" : "text-muted-foreground",
                  )}
                  aria-current={i === stepIndex ? "step" : undefined}
                >
                  {s.label}
                </span>
              </li>
            ))}
          </ol>
        </nav>

        <div className="rounded-3xl border border-border-subtle bg-surface p-5 shadow-card sm:p-7">
          <div className="mb-5 flex items-center gap-2">
            {stepIndex > 0 && (
              <Button variant="ghost" size="icon-sm" onClick={back} aria-label="Atrás" className="-ml-1.5">
                <ArrowLeft />
              </Button>
            )}
            <h2 className="text-title-3">
              {step === "service" && "Elige un servicio"}
              {step === "professional" && "Elige un profesional"}
              {step === "date" && "Elige una fecha"}
              {step === "time" && (date ? capitalize(format(parseISO(date), "EEEE d 'de' MMMM")) : "Elige una hora")}
              {step === "review" && "Revisa y confirma"}
            </h2>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              {step === "service" && (
                <ul className="grid gap-2">
                  {visibleServices.map((s) => (
                    <li key={s.id}>
                      <ChoiceButton selected={s.id === serviceId} onClick={() => chooseService(s.id)}>
                        <div className="min-w-0 flex-1">
                          <div className="text-headline">{s.name}</div>
                          {s.description && <p className="mt-0.5 line-clamp-1 text-subhead text-secondary-foreground">{s.description}</p>}
                          <div className="mt-1 flex gap-3 text-footnote text-muted-foreground">
                            <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {formatDuration(s.duration_minutes)}</span>
                          </div>
                        </div>
                        <span className="text-headline tabular">{formatPrice(s.price_cents, business.currency)}</span>
                      </ChoiceButton>
                    </li>
                  ))}
                  {visibleServices.length === 0 && <EmptyState compact title="No hay servicios disponibles" description="Este negocio no tiene servicios reservables en este momento." />}
                </ul>
              )}

              {step === "professional" && (
                <ul className="grid gap-2">
                  {business.allowAnyProfessional && qualified.length > 1 && (
                    <li>
                      <ChoiceButton selected={employeeId === ANY} onClick={() => chooseEmployee(ANY)}>
                        <span className="flex size-10 items-center justify-center rounded-full bg-primary-tint text-primary">
                          <Users className="size-5" />
                        </span>
                        <div className="flex-1">
                          <div className="text-headline">Cualquier profesional disponible</div>
                          <div className="text-subhead text-secondary-foreground">Ver más horarios libres</div>
                        </div>
                      </ChoiceButton>
                    </li>
                  )}
                  {qualified.map((e) => (
                    <li key={e.id}>
                      <ChoiceButton selected={employeeId === e.id} onClick={() => chooseEmployee(e.id)}>
                        <Avatar name={e.full_name} src={e.avatar_url} color={e.color} />
                        <div className="flex-1">
                          <div className="text-headline">{e.full_name}</div>
                          {e.title && <div className="text-subhead text-secondary-foreground">{e.title}</div>}
                        </div>
                      </ChoiceButton>
                    </li>
                  ))}
                  {qualified.length === 0 && (
                    <EmptyState compact title="Nadie ofrece este servicio todavía" description="Elige otro servicio o vuelve a consultar más tarde." />
                  )}
                </ul>
              )}

              {step === "date" && (
                <div>
                  <MonthCalendar
                    month={month}
                    onMonthChange={setMonth}
                    selected={date}
                    onSelect={chooseDate}
                    today={today}
                    minMonth={today.slice(0, 7)}
                    maxMonth={maxDate.slice(0, 7)}
                    availability={days}
                    loading={daysLoading}
                  />
                  {daysError && <InlineError message={daysError} onRetry={() => setReloadKey((k) => k + 1)} />}
                  {!daysLoading && days && Object.values(days).every((n) => n === 0) && !daysError && (
                    <p className="mt-4 rounded-xl bg-fill/60 px-4 py-3 text-subhead text-secondary-foreground">
                      No hay horarios libres este mes. Prueba con el mes siguiente{business.allowAnyProfessional && employeeId !== ANY ? " o elige “Cualquier profesional disponible”" : ""}.
                    </p>
                  )}
                  <p className="mt-5 text-footnote text-muted-foreground">
                    Los horarios se muestran en la zona horaria del negocio ({tz.replace(/_/g, " ")}, {tzAbbreviation(tz)}).
                  </p>
                </div>
              )}

              {step === "time" && (
                <div>
                  {slotsError ? (
                    <InlineError message={slotsError} onRetry={() => setReloadKey((k) => k + 1)} />
                  ) : slots === null ? (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-busy>
                      {Array.from({ length: 12 }).map((_, i) => (
                        <Skeleton key={i} className="h-11 rounded-xl" />
                      ))}
                    </div>
                  ) : slots.length === 0 ? (
                    <EmptyState
                      compact
                      icon={CalendarCheck2}
                      title="Sin disponibilidad"
                      description="Todos los horarios de este día acaban de ocuparse. Elige otra fecha."
                      action={<Button variant="secondary" onClick={() => setStep("date")}>Elegir otra fecha</Button>}
                    />
                  ) : (
                    <TimeSlots slots={slots} timezone={tz} selected={slot?.start ?? null} onSelect={chooseSlot} />
                  )}
                  <p className="mt-5 text-footnote text-muted-foreground">Times in {tzAbbreviation(tz)}.</p>
                </div>
              )}

              {step === "review" && service && slot && (
                <div className="grid gap-5">
                  <dl className="divide-y divide-border-subtle rounded-2xl bg-surface-sunken ring-1 ring-border-subtle">
                    <ReviewRow label="Servicio" value={service.name} detail={formatDuration(service.duration_minutes)} onEdit={() => setStep("service")} />
                    <ReviewRow
                      label="Profesional"
                      value={employee?.full_name ?? "El primero disponible"}
                      detail={employee?.title || (employeeId === ANY ? "Se asigna al confirmar" : undefined)}
                      onEdit={() => setStep("professional")}
                    />
                    <ReviewRow
                      label="Fecha y hora"
                      value={capitalize(formatInZone(slot.start, tz, "EEEE d 'de' MMMM"))}
                      detail={`${formatInZone(slot.start, tz, "h:mm a")} – ${formatInZone(slot.end, tz, "h:mm a")} ${tzAbbreviation(tz, new Date(slot.start))}`}
                      onEdit={() => setStep("time")}
                    />
                    <ReviewRow label="Precio" value={formatPrice(service.price_cents, business.currency)} detail="Pagas en el negocio" />
                  </dl>
                  <div className="grid gap-1.5">
                    <Label htmlFor="notes">Nota para {business.name}</Label>
                    <Textarea
                      id="notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value.slice(0, 1000))}
                      placeholder="Algo que deban saber antes de tu visita (opcional)"
                      className="min-h-20"
                    />
                  </div>
                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-surface-sunken p-4 ring-1 ring-border-subtle">
                    <input
                      type="checkbox"
                      checked={flexible}
                      onChange={(e) => setFlexible(e.target.checked)}
                      className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]"
                    />
                    <span>
                      <span className="block text-callout font-medium">Mi horario es flexible</span>
                      <span className="block text-footnote text-secondary-foreground">
                        {business.name} podrá mover tu cita a otra hora o profesional si lo necesita. Te avisaremos.
                      </span>
                    </span>
                  </label>
                  <p className="text-footnote text-muted-foreground">
                    Cancelación gratuita hasta {business.cancellationWindowHours} horas antes.{" "}
                    {business.policyText}
                  </p>
                  {!user && business.allowGuestBooking && (
                    <div className="grid gap-3">
                      <div className="text-headline">Tus datos</div>
                      <GuestField id="guest-name" label="Nombre" autoComplete="name" value={guest.fullName} error={guestErrors.fullName}
                        onChange={(v) => setGuest({ ...guest, fullName: v })} />
                      <GuestField id="guest-phone" label="Teléfono" type="tel" inputMode="tel" autoComplete="tel" value={guest.phone} error={guestErrors.phone}
                        onChange={(v) => setGuest({ ...guest, phone: v })} />
                      <GuestField id="guest-email" label="Correo (opcional)" type="email" inputMode="email" autoComplete="email" value={guest.email} error={guestErrors.email}
                        hint="Te enviaremos la confirmación y el enlace para gestionar tu cita."
                        onChange={(v) => setGuest({ ...guest, email: v })} />
                    </div>
                  )}
                  {user || business.allowGuestBooking ? (
                    <>
                      <Button size="xl" onClick={confirm} loading={submitting} className="w-full">
                        {submitting ? "Reservando…" : "Confirmar reserva"}
                      </Button>
                      {user ? (
                        <p className="text-center text-footnote text-muted-foreground">Reservando como {user.name} ({user.email})</p>
                      ) : (
                        <p className="text-center text-footnote text-muted-foreground">
                          Al reservar aceptas los{" "}
                          <Link href="/terminos" target="_blank" className="text-primary hover:underline">Términos</Link> y la{" "}
                          <Link href="/privacidad" target="_blank" className="text-primary hover:underline">Política de privacidad</Link>.
                          <br />
                          No necesitas cuenta. ¿Ya tienes una?{" "}
                          <Link href={`/login?next=${encodeURIComponent(currentHref)}`} className="font-medium text-primary hover:underline">
                            Inicia sesión
                          </Link>
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="grid gap-2 rounded-2xl bg-primary-tint p-4">
                      <p className="text-callout font-medium">Este negocio pide una cuenta para reservar</p>
                      <p className="text-subhead text-secondary-foreground">Inicia sesión o crea una cuenta; guardaremos tu selección.</p>
                      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                        <Button asChild size="lg" className="sm:flex-1">
                          <Link href={`/login?next=${encodeURIComponent(currentHref)}`}>Iniciar sesión</Link>
                        </Button>
                        <Button asChild size="lg" variant="outline" className="sm:flex-1">
                          <Link href={`/register?next=${encodeURIComponent(currentHref)}`}>Crear cuenta</Link>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Summary */}
      <aside className="hidden lg:block">
        <div className="sticky top-20 rounded-3xl border border-border-subtle bg-surface p-6 shadow-card">
          <div className="text-footnote font-semibold tracking-wide text-muted-foreground uppercase">Tu reserva</div>
          <div className="mt-2 text-title-3">{business.name}</div>
          {business.address && (
            <div className="mt-1 flex gap-1.5 text-subhead text-secondary-foreground">
              <MapPin className="mt-0.5 size-3.5 shrink-0" /> {business.address}
            </div>
          )}
          <div className="mt-5 grid gap-3 border-t border-border-subtle pt-5 text-callout">
            <SummaryLine label="Servicio" value={service?.name} />
            <SummaryLine label="Con" value={employee?.full_name ?? (employeeId === ANY ? "El primero disponible" : undefined)} />
            <SummaryLine label="Fecha" value={date ? format(parseISO(date), "EEE d MMM") : undefined} />
            <SummaryLine label="Hora" value={slot ? formatInZone(slot.start, tz, "h:mm a") : undefined} />
          </div>
          {service && (
            <div className="mt-5 flex items-baseline justify-between border-t border-border-subtle pt-5">
              <span className="text-callout text-secondary-foreground">Total</span>
              <span className="text-title-3 tabular">{formatPrice(service.price_cents, business.currency)}</span>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function ChoiceButton({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-all focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none",
        selected ? "border-primary bg-primary-tint" : "border-border-subtle bg-surface hover:border-border hover:bg-surface-sunken",
      )}
    >
      {children}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  );
}

function ReviewRow({ label, value, detail, onEdit }: { label: string; value: string; detail?: string; onEdit?: () => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
        <dt className="text-footnote text-muted-foreground sm:w-24 sm:shrink-0 sm:text-subhead">{label}</dt>
        <dd className="min-w-0 flex-1">
          <div className="text-callout font-medium">{value}</div>
          {detail && <div className="text-footnote text-secondary-foreground">{detail}</div>}
        </dd>
      </div>
      {onEdit && (
        <button type="button" onClick={onEdit} className="-mr-2 min-h-11 shrink-0 cursor-pointer rounded-lg px-2 text-subhead font-medium text-primary hover:underline">
          Cambiar
        </button>
      )}
    </div>
  );
}

function ManageLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-4 rounded-2xl bg-primary-tint p-4 text-left">
      <div className="text-callout font-medium">Guarda el enlace de tu cita</div>
      <p className="mt-0.5 text-footnote text-secondary-foreground">
        Con él puedes ver, cambiar o cancelar tu cita sin cuenta. Si dejaste tu correo, también te lo enviamos.
      </p>
      <div className="mt-3 flex gap-2">
        <input readOnly value={url} aria-label="Enlace de tu cita" onFocus={(e) => e.target.select()}
          className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-footnote" />
        <Button
          type="button"
          size="md"
          variant="secondary"
          onClick={async () => {
            try {
              if (navigator.share) await navigator.share({ title: "Mi cita", url });
              else {
                await navigator.clipboard.writeText(url);
                setCopied(true);
              }
            } catch {
              /* user dismissed the share sheet */
            }
          }}
        >
          {copied ? "Copiado" : "Guardar"}
        </Button>
      </div>
    </div>
  );
}

function GuestField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  ...input
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
} & Omit<React.ComponentProps<"input">, "id" | "value" | "onChange">) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className="h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-body transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-ring/60 focus-visible:outline-none aria-invalid:border-destructive"
        {...input}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-footnote text-destructive">{error}</p>
      ) : (
        hint && <p className="text-footnote text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

function SummaryLine({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-secondary-foreground">{label}</span>
      <span className={cn("text-right", value ? "font-medium" : "text-muted-foreground")}>{value ?? "—"}</span>
    </div>
  );
}

function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-destructive-tint px-4 py-3 text-callout text-destructive">
      {message}
      <Button size="sm" variant="ghost" onClick={onRetry}>
        <RefreshCw /> Reintentar
      </Button>
    </div>
  );
}

function Confirmation({ business, service, booked }: { business: WizardBusiness; service: Service; booked: BookedAppointment }) {
  const tz = business.timezone;
  const pending = booked.status === "pending";
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="mx-auto max-w-lg rounded-3xl border border-border-subtle bg-surface p-8 text-center shadow-card"
    >
      <motion.div
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.05 }}
        className={cn(
          "mx-auto flex size-16 items-center justify-center rounded-full",
          pending ? "bg-warning-tint text-warning" : "bg-success-solid text-white",
        )}
      >
        {pending ? <Hourglass className="size-8" /> : <Check className="size-8" strokeWidth={3} />}
      </motion.div>
      <h2 className="mt-5 text-title-2">{pending ? "Solicitud enviada" : "¡Cita reservada!"}</h2>
      <p className="mt-1.5 text-callout text-secondary-foreground">
        {pending
          ? `${business.name} confirmará tu cita en breve. Te avisaremos.`
          : `Guardamos tu cita en ${business.name}${business.name.endsWith(".") ? "" : "."}`}
      </p>
      <div className="mt-6 rounded-2xl bg-surface-sunken p-5 text-left ring-1 ring-border-subtle">
        <div className="flex items-center justify-between gap-2">
          <div className="text-headline">{service.name}</div>
          <Badge tone={pending ? "warning" : "primary"}>{pending ? "Pendiente" : "Confirmada"}</Badge>
        </div>
        <div className="mt-2 text-callout">{capitalize(formatInZone(booked.startsAt, tz, "EEEE d 'de' MMMM · h:mm a"))} {tzAbbreviation(tz, new Date(booked.startsAt))}</div>
        {booked.employeeName && <div className="text-subhead text-secondary-foreground">con {booked.employeeName}</div>}
        {business.address && <div className="mt-2 text-subhead text-secondary-foreground">{business.address}</div>}
      </div>
      {booked.manageUrl && <ManageLink url={booked.manageUrl} />}
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button asChild size="lg" className="sm:flex-1">
          {booked.manageUrl ? <a href={booked.manageUrl}>Ver mi cita</a> : <Link href="/account/appointments">Ver mis citas</Link>}
        </Button>
        <Button
          size="lg"
          variant="secondary"
          className="sm:flex-1"
          onClick={() =>
            downloadIcs(
              `${business.slug}-cita.ics`,
              buildIcs({
                uid: booked.id,
                title: `${service.name} — ${business.name}`,
                start: booked.startsAt,
                end: booked.endsAt,
                location: business.address,
                description: [booked.employeeName && `Con ${booked.employeeName}`, booked.manageUrl && `Gestiona tu cita: ${booked.manageUrl}`]
                  .filter(Boolean)
                  .join("\n") || undefined,
              }),
            )
          }
        >
          <CalendarPlus /> Añadir al calendario
        </Button>
      </div>
    </motion.div>
  );
}
