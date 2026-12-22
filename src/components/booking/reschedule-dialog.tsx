"use client";

import { useState, useTransition } from "react";
import { addDays, parseISO } from "date-fns";
import { toast } from "sonner";
import { rescheduleAppointment } from "@/actions/appointments";
import type { ActionResult } from "@/lib/errors";
import { MonthCalendar } from "@/components/booking/month-calendar";
import { TimeSlots } from "@/components/booking/time-slots";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useKeyedRequest } from "@/hooks/use-keyed-request";
import { fetchAvailableDays, fetchSlots, type Slot } from "@/lib/availability";
import { capitalize, format, formatInZone, todayInZone } from "@/lib/format";

/** Customer-facing reschedule: same service and professional, new time. */
export function RescheduleDialog({
  open,
  onOpenChange,
  appointment,
  onReschedule,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment: { id: string; businessId: string; serviceId: string; employeeId: string; timezone: string; serviceName: string; employeeName: string };
  /** Override how the change is saved (e.g. a guest's private-link action). */
  onReschedule?: (startsAt: string) => Promise<ActionResult>;
}) {
  const tz = appointment.timezone;
  const [today] = useState(() => todayInZone(tz));
  const maxDate = format(addDays(parseISO(today), 92), "yyyy-MM-dd");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [date, setDateState] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const setDate = (d: string | null) => {
    setDateState(d);
    setSlot(null);
  };
  const [pending, start] = useTransition();

  const monthStart = `${month}-01`;
  const from = monthStart < today ? today : monthStart;
  const endOfMonth = format(new Date(parseISO(monthStart).getFullYear(), parseISO(monthStart).getMonth() + 1, 0), "yyyy-MM-dd");
  const count = Math.round((parseISO(endOfMonth).getTime() - parseISO(from).getTime()) / 86400000) + 1;
  const daysRequest = useKeyedRequest(open ? `${appointment.id}|${from}|${count}` : null, () =>
    fetchAvailableDays({ businessId: appointment.businessId, serviceId: appointment.serviceId, employeeId: appointment.employeeId, from, days: count }).catch(
      () => ({}) as Record<string, number>,
    ),
  );
  const days = daysRequest.data ?? null;

  const slotsRequest = useKeyedRequest(date ? `${appointment.id}|${date}` : null, () =>
    fetchSlots({ businessId: appointment.businessId, serviceId: appointment.serviceId, employeeId: appointment.employeeId, date: date! }).catch(
      () => [] as Slot[],
    ),
  );
  const slots = slotsRequest.data ?? null;

  const submit = () =>
    start(async () => {
      if (!slot) return;
      const result = onReschedule ? await onReschedule(slot.start) : await rescheduleAppointment(appointment.id, slot.start);
      if (result.ok) {
        toast.success("Cita reprogramada", { description: capitalize(formatInZone(slot.start, tz, "EEEE d 'de' MMMM 'a las' h:mm a")) });
        onOpenChange(false);
      } else {
        toast.error(result.error);
      }
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Cambiar cita</DialogTitle>
          <DialogDescription>
            {appointment.serviceName} con {appointment.employeeName}
          </DialogDescription>
        </DialogHeader>
        {!date ? (
          <MonthCalendar
            month={month}
            onMonthChange={setMonth}
            selected={date}
            onSelect={setDate}
            today={today}
            minMonth={today.slice(0, 7)}
            maxMonth={maxDate.slice(0, 7)}
            availability={days}
            loading={days === null}
          />
        ) : (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="text-headline">{capitalize(format(parseISO(date), "EEEE d 'de' MMMM"))}</div>
              <Button variant="ghost" size="sm" onClick={() => setDate(null)}>
                Cambiar fecha
              </Button>
            </div>
            {slots === null ? (
              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-11 rounded-xl" />)}
              </div>
            ) : slots.length === 0 ? (
              <p className="text-callout text-muted-foreground">No quedan horarios este día.</p>
            ) : (
              <div className="max-h-[45vh] overflow-y-auto pr-1">
                <TimeSlots slots={slots} timezone={tz} selected={slot?.start ?? null} onSelect={setSlot} />
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Mantener la hora actual
          </Button>
          <Button onClick={submit} disabled={!slot} loading={pending}>
            {slot ? `Mover al ${formatInZone(slot.start, tz, "d MMM, h:mm a")}` : "Elige una hora"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
