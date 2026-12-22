"use client";

import { useState, useTransition } from "react";
import { CalendarClock, XCircle } from "lucide-react";
import { toast } from "sonner";
import { guestCancelAppointment, guestRescheduleAppointment } from "@/actions/appointments";
import { RescheduleDialog } from "@/components/booking/reschedule-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";

/** Change or cancel a booking made without an account, through its private link. */
export function GuestAppointmentActions({
  token,
  appointment,
  canReschedule,
  canCancel,
  windows,
}: {
  token: string;
  appointment: { id: string; businessId: string; serviceId: string; employeeId: string; timezone: string; serviceName: string; employeeName: string };
  canReschedule: boolean;
  canCancel: boolean;
  windows: { reschedule: number; cancel: number };
}) {
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();

  const cancel = () =>
    start(async () => {
      const result = await guestCancelAppointment(token, reason);
      if (result.ok) {
        toast.success("Cita cancelada");
        setCancelOpen(false);
      } else toast.error(result.error);
    });

  return (
    <>
      <div className="mt-6 grid gap-2">
        <Button size="xl" variant="secondary" disabled={!canReschedule} onClick={() => setRescheduleOpen(true)}>
          <CalendarClock /> Cambiar fecha u hora
        </Button>
        <Button size="xl" variant="destructive-ghost" disabled={!canCancel} onClick={() => setCancelOpen(true)}>
          <XCircle /> Cancelar cita
        </Button>
        {(!canReschedule || !canCancel) && (
          <p className="text-center text-footnote text-muted-foreground">
            Los cambios se permiten hasta {windows.reschedule} h antes y las cancelaciones hasta {windows.cancel} h antes. Para otros
            cambios, llama al negocio.
          </p>
        )}
      </div>

      <RescheduleDialog
        open={rescheduleOpen}
        onOpenChange={setRescheduleOpen}
        appointment={appointment}
        onReschedule={(startsAt) => guestRescheduleAppointment(token, startsAt)}
      />

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Cancelar esta cita?</DialogTitle>
            <DialogDescription>El horario quedará libre para otras personas.</DialogDescription>
          </DialogHeader>
          <label htmlFor="guest-cancel-reason" className="text-subhead font-medium">Motivo (opcional)</label>
          <Textarea id="guest-cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Cuéntale al negocio por qué" />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>Mantener cita</Button>
            <Button variant="destructive" loading={pending} onClick={cancel}>Cancelar cita</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
