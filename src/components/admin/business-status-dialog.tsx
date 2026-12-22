"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { setBusinessStatus } from "@/actions/admin";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import type { BusinessStatus } from "@/lib/constants";

const COPY: Record<BusinessStatus, { title: string; body: string; cta: string; destructive?: boolean }> = {
  active: { title: "Activar", body: "El negocio aparece en las búsquedas y puede recibir reservas.", cta: "Activar negocio" },
  pending: { title: "Devolver a revisión", body: "El negocio queda oculto para los clientes hasta que se apruebe.", cta: "Enviar a revisión" },
  suspended: { title: "Suspender", body: "La página de reservas se oculta y se bloquean las nuevas reservas. Se conservan los datos. El dueño verá tu motivo.", cta: "Suspender negocio", destructive: true },
  deactivated: { title: "Desactivar", body: "Para negocios que cerraron o pidieron darse de baja. La página deja de estar en línea; se conservan los datos.", cta: "Desactivar negocio", destructive: true },
};

export function BusinessStatusDialog({
  business,
  status,
  onOpenChange,
}: {
  business: { id: string; name: string } | null;
  status: BusinessStatus | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const copy = status ? COPY[status] : null;
  const needsReason = status === "suspended" || status === "deactivated";

  const submit = () =>
    start(async () => {
      if (!business || !status) return;
      setError(null);
      const result = await setBusinessStatus({ businessId: business.id, status, reason });
      if (result.ok) {
        toast.success(result.message);
        setReason("");
        onOpenChange(false);
      } else setError(result.fieldErrors?.reason?.[0] ?? result.error);
    });

  return (
    <Dialog open={!!business && !!status} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {copy && business && (
          <>
            <DialogHeader>
              <DialogTitle>{copy.title} {business.name}?</DialogTitle>
              <DialogDescription>{copy.body}</DialogDescription>
            </DialogHeader>
            <Field label="Motivo" htmlFor="status-reason" optional={!needsReason} error={error ?? undefined} description="Se comparte con el dueño del negocio.">
              <Textarea id="status-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
            </Field>
            <DialogFooter>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancelar</Button>
              <Button variant={copy.destructive ? "destructive" : "primary"} loading={pending} onClick={submit}>{copy.cta}</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** One-click approve for the pending queue. */
export function ApproveButton({ businessId }: { businessId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="tinted"
      loading={pending}
      onClick={() =>
        start(async () => {
          const r = await setBusinessStatus({ businessId, status: "active" });
          if (r.ok) toast.success("Negocio aprobado", { description: "Se avisó al dueño." });
          else toast.error(r.error);
        })
      }
    >
      <Check /> Aprobar
    </Button>
  );
}
