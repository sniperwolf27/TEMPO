"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { rescheduleAppointment } from "@/actions/appointments";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import type { Slot } from "@/lib/availability";
import { formatInZone, todayInZone } from "@/lib/format";
import { StaffSlotPicker } from "./staff-slot-picker";

export type TeamOption = { id: string; full_name: string; service_ids: string[]; is_active: boolean };

/** Staff reschedule: any date, optionally a different team member who offers the service. */
export function StaffRescheduleDialog({
  open,
  onOpenChange,
  appointment,
  team,
  timezone,
  businessId,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment: { id: string; service_id: string; employee_id: string; starts_at: string; service_name: string };
  team: TeamOption[];
  timezone: string;
  businessId: string;
  onDone?: () => void;
}) {
  const today = todayInZone(timezone);
  const currentDay = formatInZone(appointment.starts_at, timezone, "yyyy-MM-dd");
  const [date, setDate] = useState(currentDay < today ? today : currentDay);
  const [employeeId, setEmployeeId] = useState(appointment.employee_id);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [pending, start] = useTransition();
  const eligible = team.filter((t) => t.is_active && t.service_ids.includes(appointment.service_id));

  const submit = () =>
    start(async () => {
      if (!slot) return;
      const result = await rescheduleAppointment(appointment.id, slot.start, employeeId);
      if (result.ok) {
        toast.success("Appointment moved", { description: formatInZone(slot.start, timezone, "EEEE, MMMM d 'at' h:mm a") });
        onOpenChange(false);
        onDone?.();
      } else toast.error(result.error);
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Reschedule</DialogTitle>
          <DialogDescription>
            {appointment.service_name} · currently {formatInZone(appointment.starts_at, timezone, "EEE, MMM d 'at' h:mm a")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <Field label="Team member" htmlFor="reschedule-employee">
            <NativeSelect
              id="reschedule-employee"
              value={employeeId}
              onChange={(e) => {
                setEmployeeId(e.target.value);
                setSlot(null);
              }}
            >
              {eligible.map((t) => (
                <option key={t.id} value={t.id}>{t.full_name}</option>
              ))}
            </NativeSelect>
          </Field>
          <StaffSlotPicker
            businessId={businessId}
            serviceId={appointment.service_id}
            employeeId={employeeId}
            timezone={timezone}
            date={date}
            onDateChange={setDate}
            minDate={today}
            value={slot}
            onChange={setSlot}
            excludeAppointmentId={appointment.id}
          />
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={!slot} loading={pending}>
            {slot ? `Move to ${formatInZone(slot.start, timezone, "MMM d, h:mm a")}` : "Choose a time"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
