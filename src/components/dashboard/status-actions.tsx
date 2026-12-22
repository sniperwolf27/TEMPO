"use client";

import { useState, useTransition } from "react";
import { Check, CheckCheck, Lock, UserX, X } from "lucide-react";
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
        toast.success(`Marcada como ${APPOINTMENT_STATUS[status].label.toLowerCase()}`);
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
        <CheckCheck /> Completar
      </Button>
    );
  if (a.confirm)
    return (
      <Button size="sm" variant="tinted" loading={pending && target === "confirmed"} onClick={() => change(id, "confirmed")}>
        <Check /> Confirmar
      </Button>
    );
  return null;
}

export function StatusActionBar({
  id,
  status,
  startsAt,
  nowMs,
  flexible = true,
  onReschedule,
  onDone,
}: {
  id: string;
  status: AppointmentStatus;
  startsAt: string;
  nowMs: number;
  /** Only flexible bookings can be moved by the business. */
  flexible?: boolean;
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
        toast.success("Cita cancelada", { description: "Se avisó al cliente." });
        setCancelOpen(false);
        onDone?.();
      } else toast.error(result.error);
    });

  if (!Object.values(a).some(Boolean)) {
    return <p className="text-subhead text-muted-foreground">Esta cita está {APPOINTMENT_STATUS[status].label.toLowerCase()}; no hay más acciones.</p>;
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {a.confirm && (
          <Button loading={pending && target === "confirmed"} onClick={() => change(id, "confirmed")} className="col-span-2">
            <Check /> Confirmar cita
          </Button>
        )}
        {a.complete && (
          <Button variant={a.confirm ? "secondary" : "primary"} loading={pending && target === "completed"} onClick={() => change(id, "completed")}>
            <CheckCheck /> {status === "no_show" ? "Marcar completada" : "Completada"}
          </Button>
        )}
        {a.noShow && (
          <Button variant="secondary" loading={pending && target === "no_show"} onClick={() => change(id, "no_show")}>
            <UserX /> {status === "completed" ? "Marcar ausencia" : "No asistió"}
          </Button>
        )}
        {a.restore && (
          <Button variant="secondary" className="col-span-2" loading={pending && target === "confirmed"} onClick={() => change(id, "confirmed")}>
            Restaurar cita
          </Button>
        )}
        {a.reschedule && onReschedule && flexible && (
          <Button variant="secondary" onClick={onReschedule}>
            Reprogramar
          </Button>
        )}
        {a.cancel && (
          <Button variant="destructive-ghost" onClick={() => setCancelOpen(true)}>
            <X /> Cancelar
          </Button>
        )}
      </div>
      {a.reschedule && onReschedule && !flexible && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-fill/50 px-3 py-2.5 text-footnote text-secondary-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" />
          Horario fijo: el cliente no la marcó como flexible, así que solo él puede cambiarla. Puedes contactarle o cancelarla.
        </p>
      )}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Cancelar esta cita?</DialogTitle>
            <DialogDescription>Se avisará al cliente y el horario volverá a quedar disponible.</DialogDescription>
          </DialogHeader>
          <Field label="Motivo" htmlFor="staff-cancel-reason" optional description="Se comparte con el cliente.">
            <Textarea id="staff-cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />
          </Field>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>Mantener cita</Button>
            <Button variant="destructive" loading={cancelling} onClick={cancel}>Cancelar cita</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
