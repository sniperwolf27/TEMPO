"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { CalendarClock, CalendarPlus, Clock, MapPin, MoreHorizontal, RotateCcw, Shuffle, XCircle } from "lucide-react";
import { toast } from "sonner";
import { cancelAppointment } from "@/actions/appointments";
import { BusinessLogo } from "@/components/business/business-cover";
import { RescheduleDialog } from "@/components/booking/reschedule-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import type { MyAppointment } from "@/lib/queries/account";
import { formatDuration, formatInZone, formatPrice, tzAbbreviation } from "@/lib/format";
import { AddToCalendarDialog } from "@/components/booking/add-to-calendar";

export function MyAppointmentCard({ appointment: a, nowMs }: { appointment: MyAppointment; nowMs: number }) {
  const [cancelOpen, setCancelOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const tz = a.business?.timezone ?? "UTC";
  const upcoming = (a.status === "pending" || a.status === "confirmed") && new Date(a.starts_at).getTime() > nowMs;
  const hoursUntil = (new Date(a.starts_at).getTime() - nowMs) / 3_600_000;
  const cancelWindow = a.business?.settings?.cancellation_window_hours ?? 24;
  const rescheduleWindow = a.business?.settings?.reschedule_window_hours ?? 24;
  const canCancel = upcoming && hoursUntil >= cancelWindow;
  const canReschedule = upcoming && hoursUntil >= rescheduleWindow;
  const minutes = Math.round((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000);
  const address = [a.business?.address_line, a.business?.city, a.business?.region].filter(Boolean).join(", ");

  const doCancel = () =>
    start(async () => {
      const result = await cancelAppointment(a.id, reason);
      if (result.ok) {
        toast.success("Cita cancelada");
        setCancelOpen(false);
      } else toast.error(result.error);
    });

  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:flex-row sm:items-center">
      <div className="flex w-16 shrink-0 flex-col items-center rounded-2xl bg-surface-sunken py-2 ring-1 ring-border-subtle">
        <span className="text-caption font-semibold text-destructive uppercase">{formatInZone(a.starts_at, tz, "MMM")}</span>
        <span className="text-title-2 leading-none tabular">{formatInZone(a.starts_at, tz, "d")}</span>
        <span className="text-caption text-muted-foreground">{formatInZone(a.starts_at, tz, "EEE")}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-headline">{a.service_name}</h3>
          <StatusBadge status={a.status} />
        </div>
        <div className="mt-1 flex items-center gap-2 text-callout text-secondary-foreground">
          {a.business ? (
            <>
              <BusinessLogo name={a.business.name} src={a.business.logo_url} size="sm" className="size-5 rounded-md text-[9px]" />
              <Link href={`/b/${a.business.slug}`} className="hover:text-primary">{a.business.name}</Link>
            </>
          ) : (
            <span className="text-muted-foreground">El negocio ya no está disponible</span>
          )}
          {a.employee && <span className="text-muted-foreground">· {a.employee.full_name}</span>}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-footnote text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" /> {formatInZone(a.starts_at, tz, "h:mm a")} {tzAbbreviation(tz, new Date(a.starts_at))} · {formatDuration(minutes)}
          </span>
          {address && <span className="inline-flex items-center gap-1"><MapPin className="size-3" /> {address}</span>}
          <span>{formatPrice(a.price_cents, a.currency)}</span>
          {upcoming && a.is_flexible && (
            <span className="inline-flex items-center gap-1" title="El negocio puede moverla si lo necesita">
              <Shuffle className="size-3" /> Flexible
            </span>
          )}
        </div>
        {a.status === "cancelled" && a.cancellation_reason && (
          <p className="mt-1.5 text-footnote text-muted-foreground">Motivo: {a.cancellation_reason}</p>
        )}
        {upcoming && !canCancel && (
          <p className="mt-1.5 text-footnote text-warning">
            Faltan menos de {cancelWindow} h para la cita: contacta con el negocio para hacer cambios.
          </p>
        )}
      </div>
      <div className="flex items-center gap-2 sm:flex-col sm:items-end">
        {upcoming ? (
          <>
            <Button size="sm" variant="secondary" disabled={!canReschedule} onClick={() => setRescheduleOpen(true)}>
              <CalendarClock /> Cambiar
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label="Más acciones">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => setCalendarOpen(true)}>
                  <CalendarPlus /> Añadir al calendario
                </DropdownMenuItem>
                <DropdownMenuItem destructive disabled={!canCancel} onSelect={() => setCancelOpen(true)}>
                  <XCircle /> Cancelar cita
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <AddToCalendarDialog
              open={calendarOpen}
              onOpenChange={setCalendarOpen}
              icsUrl={a.calendar_url}
              event={{
                title: `${a.service_name} — ${a.business?.name ?? ""}`,
                start: a.starts_at,
                end: a.ends_at,
                location: address || undefined,
                details: a.employee?.full_name ? `Con ${a.employee.full_name}` : undefined,
              }}
            />
          </>
        ) : (
          a.business && (
            <Button asChild size="sm" variant="tinted">
              <Link href={`/b/${a.business.slug}/book?service=${a.service_id}&employee=${a.employee_id}`}>
                <RotateCcw /> Reservar de nuevo
              </Link>
            </Button>
          )
        )}
      </div>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Cancelar esta cita?</DialogTitle>
            <DialogDescription>
              {a.service_name} en {a.business?.name} el {formatInZone(a.starts_at, tz, "EEEE d 'de' MMMM 'a las' h:mm a")}.
            </DialogDescription>
          </DialogHeader>
          <label htmlFor={`reason-${a.id}`} className="text-subhead font-medium">Motivo (opcional)</label>
          <Textarea id={`reason-${a.id}`} className="mt-1.5" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Cuéntale al negocio por qué" />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>Mantener cita</Button>
            <Button variant="destructive" onClick={doCancel} loading={pending}>Cancelar cita</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {rescheduleOpen && (
        <RescheduleDialog
          open={rescheduleOpen}
          onOpenChange={setRescheduleOpen}
          appointment={{
            id: a.id,
            businessId: a.business_id,
            serviceId: a.service_id,
            employeeId: a.employee_id,
            timezone: tz,
            serviceName: a.service_name,
            employeeName: a.employee?.full_name ?? "your professional",
          }}
        />
      )}
    </article>
  );
}
