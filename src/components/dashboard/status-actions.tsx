"use client";

import { useState, useTransition } from "react";
import { Check, CheckCheck, UserX, X } from "lucide-react";
import { toast } from "sonner";
import { cancelAppointment, setAppointmentStatus } from "@/actions/appointments";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { APPOINTMENT_STATUS, type AppointmentStatus } from "@/lib/constants";

/** Which status moves are offered — mirrors the transition matrix enforced in SQL. */
export function availableActions(status: AppointmentStatus, startsAt: string, nowMs: number) {
  const started = new Date(startsAt).getTime() <= nowMs;
  return {
    confirm: status === "pending",
    complete: started && (status === "confirmed" || status === "no_show"),
    noShow: started && (status === "confirmed" || status === "completed"),
    restore: status === "cancelled" && !started,
    cancel: status === "pending" || status === "confirmed",
    reschedule: status === "pending" || status === "confirmed",
  };
}

export function useStatusChange(onDone?: () => void) {
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<AppointmentStatus | null>(null);
  const change = (id: string, status: AppointmentStatus) => {
    setTarget(status);
    start(async () => {
      const result = await setAppointmentStatus(id, status);
      if (result.ok) {
        toast.success(`Marked as ${APPOINTMENT_STATUS[status].label.toLowerCase()}`);
        onDone?.();
      } else toast.error(result.error);
      setTarget(null);
    });
  };
  return { change, pending, target };
}

/** Compact inline buttons for list rows. */
export function QuickStatusActions({ id, status, startsAt, nowMs }: { id: string; status: AppointmentStatus; startsAt: string; nowMs: number }) {
  const { change, pending, target } = useStatusChange();
  const a = availableActions(status, startsAt, nowMs);
  if (a.complete && status === "confirmed")
    return (
      <Button size="sm" variant="tinted" loading={pending && target === "completed"} onClick={() => change(id, "completed")}>
        <CheckCheck /> Complete
      </Button>
    );
  if (a.confirm)
    return (
      <Button size="sm" variant="tinted" loading={pending && target === "confirmed"} onClick={() => change(id, "confirmed")}>
        <Check /> Confirm
      </Button>
    );
  return null;
}

export function StatusActionBar({
  id,
  status,
  startsAt,
  nowMs,
  onReschedule,
  onDone,
}: {
  id: string;
  status: AppointmentStatus;
  startsAt: string;
  nowMs: number;
  onReschedule?: () => void;
  onDone?: () => void;
}) {
  const { change, pending, target } = useStatusChange(onDone);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [cancelling, startCancel] = useTransition();
  const a = availableActions(status, startsAt, nowMs);

  const cancel = () =>
    startCancel(async () => {
      const result = await cancelAppointment(id, reason);
      if (result.ok) {
        toast.success("Appointment cancelled", { description: "The customer has been notified." });
        setCancelOpen(false);
        onDone?.();
      } else toast.error(result.error);
    });

  if (!Object.values(a).some(Boolean)) {
    return <p className="text-subhead text-muted-foreground">This appointment is {APPOINTMENT_STATUS[status].label.toLowerCase()}; no further actions.</p>;
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {a.confirm && (
          <Button loading={pending && target === "confirmed"} onClick={() => change(id, "confirmed")} className="col-span-2">
            <Check /> Confirm appointment
          </Button>
        )}
        {a.complete && (
          <Button variant={a.confirm ? "secondary" : "primary"} loading={pending && target === "completed"} onClick={() => change(id, "completed")}>
            <CheckCheck /> {status === "no_show" ? "Mark completed" : "Completed"}
          </Button>
        )}
        {a.noShow && (
          <Button variant="secondary" loading={pending && target === "no_show"} onClick={() => change(id, "no_show")}>
            <UserX /> {status === "completed" ? "Mark no-show" : "No-show"}
          </Button>
        )}
        {a.restore && (
          <Button variant="secondary" className="col-span-2" loading={pending && target === "confirmed"} onClick={() => change(id, "confirmed")}>
            Restore appointment
          </Button>
        )}
        {a.reschedule && onReschedule && (
          <Button variant="secondary" onClick={onReschedule}>
            Reschedule
          </Button>
        )}
        {a.cancel && (
          <Button variant="destructive-ghost" onClick={() => setCancelOpen(true)}>
            <X /> Cancel
          </Button>
        )}
      </div>
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this appointment?</DialogTitle>
            <DialogDescription>The customer will be notified and the time becomes available again.</DialogDescription>
          </DialogHeader>
          <Field label="Reason" htmlFor="staff-cancel-reason" optional description="Shared with the customer.">
            <Textarea id="staff-cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />
          </Field>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>Keep appointment</Button>
            <Button variant="destructive" loading={cancelling} onClick={cancel}>Cancel appointment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
