"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { addDays, format, parseISO } from "date-fns";
import {
  ArrowLeft,
  CalendarCheck2,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { bookAppointment, type BookedAppointment } from "@/actions/appointments";
import { MonthCalendar } from "@/components/booking/month-calendar";
import { TimeSlots } from "@/components/booking/time-slots";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchAvailableDays, fetchSlots, type Slot } from "@/lib/availability";
import { formatDuration, formatInZone, formatPrice, tzAbbreviation } from "@/lib/format";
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
  maxAdvanceDays: number;
  cancellationWindowHours: number;
  policyText: string;
};

type Step = "service" | "professional" | "date" | "time" | "review" | "done";
const STEPS: { id: Exclude<Step, "done">; label: string }[] = [
  { id: "service", label: "Service" },
  { id: "professional", label: "Professional" },
  { id: "date", label: "Date" },
  { id: "time", label: "Time" },
  { id: "review", label: "Review" },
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
  const [days, setDays] = useState<Record<string, number> | null>(null);
  const [daysLoading, setDaysLoading] = useState(false);
  const [daysError, setDaysError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const apiEmployee = employeeId === ANY ? null : employeeId;

  useEffect(() => {
    if (!serviceId || !employeeId || (step !== "date" && step !== "time")) return;
    const monthStart = `${month}-01`;
    const from = monthStart < today ? today : monthStart;
    const end = format(new Date(parseISO(monthStart).getFullYear(), parseISO(monthStart).getMonth() + 1, 0), "yyyy-MM-dd");
    const last = end > maxDate ? maxDate : end;
    if (from > last) {
      setDays({});
      return;
    }
    const count = Math.round((parseISO(last).getTime() - parseISO(from).getTime()) / 86400000) + 1;
    let cancelled = false;
    setDaysLoading(true);
    setDaysError(null);
    fetchAvailableDays({ businessId: business.id, serviceId, from, days: count, employeeId: apiEmployee })
      .then((d) => !cancelled && setDays(d))
      .catch(() => !cancelled && setDaysError("We couldn't load availability."))
      .finally(() => !cancelled && setDaysLoading(false));
    return () => {
      cancelled = true;
    };
  }, [business.id, serviceId, employeeId, apiEmployee, month, today, maxDate, step, reloadKey]);

  // ----- availability: slots for the chosen day
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  useEffect(() => {
    if (!serviceId || !employeeId || !date || step !== "time") return;
    let cancelled = false;
    setSlots(null);
    setSlotsError(null);
    fetchSlots({ businessId: business.id, serviceId, date, employeeId: apiEmployee })
      .then((s) => {
        if (cancelled) return;
        setSlots(s);
        if (pendingSlot) {
          const match = s.find((x) => x.start === new Date(pendingSlot).toISOString());
          if (match) {
            setSlot(match);
            setStep("review");
          }
          setPendingSlot(null);
        }
      })
      .catch(() => !cancelled && setSlotsError("We couldn't load times for this day."));
    return () => {
      cancelled = true;
    };
  }, [business.id, serviceId, employeeId, apiEmployee, date, step, reloadKey, pendingSlot]);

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
    setDays(null);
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
      const result = await bookAppointment({
        businessId: business.id,
        serviceId: service.id,
        employeeId: employeeId === ANY ? null : employeeId,
        startsAt: slot.start,
        notes,
      });
      if (result.ok && result.data) {
        setBooked(result.data);
        setStep("done");
        window.history.replaceState(null, "", `/b/${business.slug}/book`);
        return;
      }
      if (!result.ok) {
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
    <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:gap-8">
      <div className="min-w-0">
        {/* Progress */}
        <nav aria-label="Booking progress" className="mb-6">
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
              <Button variant="ghost" size="icon-sm" onClick={back} aria-label="Back" className="-ml-1.5">
                <ArrowLeft />
              </Button>
            )}
            <h2 className="text-title-3">
              {step === "service" && "Choose a service"}
              {step === "professional" && "Choose a professional"}
              {step === "date" && "Pick a date"}
              {step === "time" && (date ? format(parseISO(date), "EEEE, MMMM d") : "Pick a time")}
              {step === "review" && "Review and confirm"}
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
                  {visibleServices.length === 0 && <EmptyState compact title="No services available" description="This business has no bookable services right now." />}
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
                          <div className="text-headline">Any available professional</div>
                          <div className="text-subhead text-secondary-foreground">See the most open times</div>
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
                    <EmptyState compact title="No one offers this service yet" description="Please choose another service or check back later." />
                  )}
                </ul>
              )}

              {step === "date" && (
                <div>
                  <MonthCalendar
                    month={month}
                    onMonthChange={(m) => {
                      setDays(null);
                      setMonth(m);
                    }}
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
                      No open times this month. Try the next month{business.allowAnyProfessional && employeeId !== ANY ? " or choose “Any available professional”" : ""}.
                    </p>
                  )}
                  <p className="mt-5 text-footnote text-muted-foreground">
                    Times are shown in the business&apos;s time zone ({tz.replace(/_/g, " ")}, {tzAbbreviation(tz)}).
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
                      title="Fully booked"
                      description="All times on this day were just taken. Please pick another date."
                      action={<Button variant="secondary" onClick={() => setStep("date")}>Choose another date</Button>}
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
                    <ReviewRow label="Service" value={service.name} detail={formatDuration(service.duration_minutes)} onEdit={() => setStep("service")} />
                    <ReviewRow
                      label="Professional"
                      value={employee?.full_name ?? "First available"}
                      detail={employee?.title || (employeeId === ANY ? "Assigned when you confirm" : undefined)}
                      onEdit={() => setStep("professional")}
                    />
                    <ReviewRow
                      label="Date & time"
                      value={formatInZone(slot.start, tz, "EEEE, MMMM d")}
                      detail={`${formatInZone(slot.start, tz, "h:mm a")} – ${formatInZone(slot.end, tz, "h:mm a")} ${tzAbbreviation(tz, new Date(slot.start))}`}
                      onEdit={() => setStep("time")}
                    />
                    <ReviewRow label="Price" value={formatPrice(service.price_cents, business.currency)} detail="Pay at the business" />
                  </dl>
                  <div className="grid gap-1.5">
                    <Label htmlFor="notes">Notes for {business.name}</Label>
                    <Textarea
                      id="notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value.slice(0, 1000))}
                      placeholder="Anything they should know before your visit (optional)"
                      className="min-h-20"
                    />
                  </div>
                  <p className="text-footnote text-muted-foreground">
                    Free cancellation up to {business.cancellationWindowHours} hours before.{" "}
                    {business.policyText}
                  </p>
                  {user ? (
                    <Button size="xl" onClick={confirm} loading={submitting} className="w-full">
                      {submitting ? "Booking…" : "Confirm booking"}
                    </Button>
                  ) : (
                    <div className="grid gap-2 rounded-2xl bg-primary-tint p-4">
                      <p className="text-callout font-medium">Sign in to confirm your booking</p>
                      <p className="text-subhead text-secondary-foreground">Your selection will be saved.</p>
                      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                        <Button asChild size="lg" className="flex-1">
                          <Link href={`/login?next=${encodeURIComponent(currentHref)}`}>Sign in</Link>
                        </Button>
                        <Button asChild size="lg" variant="outline" className="flex-1">
                          <Link href={`/register?next=${encodeURIComponent(currentHref)}`}>Create account</Link>
                        </Button>
                      </div>
                    </div>
                  )}
                  {user && <p className="text-center text-footnote text-muted-foreground">Booking as {user.name} ({user.email})</p>}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Summary */}
      <aside className="hidden lg:block">
        <div className="sticky top-20 rounded-3xl border border-border-subtle bg-surface p-6 shadow-card">
          <div className="text-footnote font-semibold tracking-wide text-muted-foreground uppercase">Your booking</div>
          <div className="mt-2 text-title-3">{business.name}</div>
          {business.address && (
            <div className="mt-1 flex gap-1.5 text-subhead text-secondary-foreground">
              <MapPin className="mt-0.5 size-3.5 shrink-0" /> {business.address}
            </div>
          )}
          <div className="mt-5 grid gap-3 border-t border-border-subtle pt-5 text-callout">
            <SummaryLine label="Service" value={service?.name} />
            <SummaryLine label="With" value={employee?.full_name ?? (employeeId === ANY ? "First available" : undefined)} />
            <SummaryLine label="Date" value={date ? format(parseISO(date), "EEE, MMM d") : undefined} />
            <SummaryLine label="Time" value={slot ? formatInZone(slot.start, tz, "h:mm a") : undefined} />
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
    <div className="flex items-center gap-4 px-4 py-3.5">
      <dt className="w-24 shrink-0 text-subhead text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1">
        <div className="text-callout font-medium">{value}</div>
        {detail && <div className="text-footnote text-secondary-foreground">{detail}</div>}
      </dd>
      {onEdit && (
        <button type="button" onClick={onEdit} className="cursor-pointer text-subhead font-medium text-primary hover:underline">
          Change
        </button>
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
        <RefreshCw /> Retry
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
        {pending ? <Loader2 className="size-8 animate-[spin_3s_linear_infinite]" /> : <Check className="size-8" strokeWidth={3} />}
      </motion.div>
      <h2 className="mt-5 text-title-2">{pending ? "Request sent" : "You're booked!"}</h2>
      <p className="mt-1.5 text-callout text-secondary-foreground">
        {pending
          ? `${business.name} will confirm your appointment shortly. We'll notify you.`
          : `We've saved your appointment at ${business.name}.`}
      </p>
      <div className="mt-6 rounded-2xl bg-surface-sunken p-5 text-left ring-1 ring-border-subtle">
        <div className="flex items-center justify-between gap-2">
          <div className="text-headline">{service.name}</div>
          <Badge tone={pending ? "warning" : "primary"}>{pending ? "Pending" : "Confirmed"}</Badge>
        </div>
        <div className="mt-2 text-callout">{formatInZone(booked.startsAt, tz, "EEEE, MMMM d · h:mm a")} {tzAbbreviation(tz, new Date(booked.startsAt))}</div>
        {booked.employeeName && <div className="text-subhead text-secondary-foreground">with {booked.employeeName}</div>}
        {business.address && <div className="mt-2 text-subhead text-secondary-foreground">{business.address}</div>}
      </div>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button asChild size="lg" className="flex-1">
          <Link href="/account/appointments">View my appointments</Link>
        </Button>
        <Button
          size="lg"
          variant="secondary"
          className="flex-1"
          onClick={() =>
            downloadIcs(
              `${business.slug}-appointment.ics`,
              buildIcs({
                uid: booked.id,
                title: `${service.name} — ${business.name}`,
                start: booked.startsAt,
                end: booked.endsAt,
                location: business.address,
                description: booked.employeeName ? `With ${booked.employeeName}` : undefined,
              }),
            )
          }
        >
          <CalendarPlus /> Add to calendar
        </Button>
      </div>
    </motion.div>
  );
}
