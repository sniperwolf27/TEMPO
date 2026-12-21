"use client";

import { useEffect, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TimeSlots } from "@/components/booking/time-slots";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchSlots, type Slot } from "@/lib/availability";
import { formatInZone } from "@/lib/format";

/**
 * Staff availability picker: live slots from the scheduling engine in staff
 * mode (no booking-notice / advance-window limits, still respects hours,
 * breaks, time off, buffers and existing appointments).
 */
export function StaffSlotPicker({
  businessId,
  serviceId,
  employeeId,
  timezone,
  date,
  onDateChange,
  minDate,
  value,
  onChange,
  excludeAppointmentId,
  preferredTime,
}: {
  businessId: string;
  serviceId: string | null;
  employeeId: string | null;
  timezone: string;
  date: string;
  onDateChange: (date: string) => void;
  minDate: string;
  value: Slot | null;
  onChange: (slot: Slot | null) => void;
  excludeAppointmentId?: string;
  preferredTime?: string;
}) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!serviceId) return;
    let cancelled = false;
    setSlots(null);
    setError(null);
    fetchSlots({ businessId, serviceId, date, employeeId, staff: true, excludeAppointmentId })
      .then((s) => {
        if (cancelled) return;
        setSlots(s);
        if (preferredTime) {
          const match = s.find((x) => formatInZone(x.start, timezone, "HH:mm") === preferredTime);
          if (match) onChange(match);
        }
      })
      .catch((e: Error) => {
        if (cancelled) return;
        setSlots([]);
        setError(e.message);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId, serviceId, employeeId, date, excludeAppointmentId]);

  const shift = (delta: number) => {
    const next = format(addDays(parseISO(date), delta), "yyyy-MM-dd");
    if (next >= minDate) {
      onChange(null);
      onDateChange(next);
    }
  };

  return (
    <div className="grid content-start gap-4">
      <div className="flex items-center gap-2">
        <Button type="button" variant="secondary" size="icon" aria-label="Previous day" onClick={() => shift(-1)} disabled={date <= minDate}>
          <ChevronLeft />
        </Button>
        <Input
          type="date"
          aria-label="Date"
          value={date}
          min={minDate}
          onChange={(e) => {
            if (e.target.value) {
              onChange(null);
              onDateChange(e.target.value);
            }
          }}
          className="flex-1"
        />
        <Button type="button" variant="secondary" size="icon" aria-label="Next day" onClick={() => shift(1)}>
          <ChevronRight />
        </Button>
      </div>
      <div className="text-subhead font-medium text-secondary-foreground">{format(parseISO(date), "EEEE, MMMM d")}</div>
      {!serviceId ? (
        <p className="text-callout text-muted-foreground">Choose a service to see open times.</p>
      ) : slots === null ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-11 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <p className="text-callout text-destructive">{error}</p>
      ) : slots.length === 0 ? (
        <p className="rounded-xl bg-fill/50 px-4 py-3 text-callout text-muted-foreground">
          No open times on this day. The team may be off, fully booked, or the business closed.
        </p>
      ) : (
        <div className="max-h-[38vh] overflow-y-auto pr-1">
          <TimeSlots slots={slots} timezone={timezone} selected={value?.start ?? null} onSelect={onChange} />
        </div>
      )}
    </div>
  );
}
