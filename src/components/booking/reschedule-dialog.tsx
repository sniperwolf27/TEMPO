"use client";

import { useEffect, useState, useTransition } from "react";
import { addDays, format, parseISO } from "date-fns";
import { toast } from "sonner";
import { rescheduleAppointment } from "@/actions/appointments";
import { MonthCalendar } from "@/components/booking/month-calendar";
import { TimeSlots } from "@/components/booking/time-slots";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchAvailableDays, fetchSlots, type Slot } from "@/lib/availability";
import { formatInZone, todayInZone } from "@/lib/format";

/** Customer-facing reschedule: same service and professional, new time. */
export function RescheduleDialog({
  open,
  onOpenChange,
  appointment,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment: { id: string; businessId: string; serviceId: string; employeeId: string; timezone: string; serviceName: string; employeeName: string };
}) {
  const tz = appointment.timezone;
  const [today] = useState(() => todayInZone(tz));
  const maxDate = format(addDays(parseISO(today), 92), "yyyy-MM-dd");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [days, setDays] = useState<Record<string, number> | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!open) return;
    const monthStart = `${month}-01`;
    const from = monthStart < today ? today : monthStart;
    const endOfMonth = format(new Date(parseISO(monthStart).getFullYear(), parseISO(monthStart).getMonth() + 1, 0), "yyyy-MM-dd");
    const count = Math.round((parseISO(endOfMonth).getTime() - parseISO(from).getTime()) / 86400000) + 1;
    let cancelled = false;
    setDays(null);
    fetchAvailableDays({ businessId: appointment.businessId, serviceId: appointment.serviceId, employeeId: appointment.employeeId, from, days: count })
      .then((d) => !cancelled && setDays(d))
      .catch(() => !cancelled && setDays({}));
    return () => {
      cancelled = true;
    };
  }, [open, month, today, appointment.businessId, appointment.serviceId, appointment.employeeId]);

  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    setSlots(null);
    setSlot(null);
    fetchSlots({ businessId: appointment.businessId, serviceId: appointment.serviceId, employeeId: appointment.employeeId, date })
      .then((s) => !cancelled && setSlots(s))
      .catch(() => !cancelled && setSlots([]));
    return () => {
      cancelled = true;
    };
  }, [date, appointment.businessId, appointment.serviceId, appointment.employeeId]);

  const submit = () =>
    start(async () => {
      if (!slot) return;
      const result = await rescheduleAppointment(appointment.id, slot.start);
      if (result.ok) {
        toast.success("Appointment rescheduled", { description: formatInZone(slot.start, tz, "EEEE, MMMM d 'at' h:mm a") });
        onOpenChange(false);
      } else {
        toast.error(result.error);
      }
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Reschedule</DialogTitle>
          <DialogDescription>
            {appointment.serviceName} with {appointment.employeeName}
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
              <div className="text-headline">{format(parseISO(date), "EEEE, MMMM d")}</div>
              <Button variant="ghost" size="sm" onClick={() => setDate(null)}>
                Change date
              </Button>
            </div>
            {slots === null ? (
              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-11 rounded-xl" />)}
              </div>
            ) : slots.length === 0 ? (
              <p className="text-callout text-muted-foreground">No times left on this day.</p>
            ) : (
              <div className="max-h-[45vh] overflow-y-auto pr-1">
                <TimeSlots slots={slots} timezone={tz} selected={slot?.start ?? null} onSelect={setSlot} />
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Keep current time
          </Button>
          <Button onClick={submit} disabled={!slot} loading={pending}>
            {slot ? `Move to ${formatInZone(slot.start, tz, "MMM d, h:mm a")}` : "Choose a time"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
