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
  active: { title: "Activate", body: "The business becomes visible in search and can take bookings.", cta: "Activate business" },
  pending: { title: "Move back to review", body: "The business is hidden from customers until approved.", cta: "Move to review" },
  suspended: { title: "Suspend", body: "The booking page is hidden and new bookings are blocked. Existing data is kept. The owner sees your reason.", cta: "Suspend business", destructive: true },
  deactivated: { title: "Deactivate", body: "Use for businesses that closed or asked to leave. The page goes offline; data is kept.", cta: "Deactivate business", destructive: true },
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
            <Field label="Reason" htmlFor="status-reason" optional={!needsReason} error={error ?? undefined} description="Shared with the business owner.">
              <Textarea id="status-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
            </Field>
            <DialogFooter>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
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
          if (r.ok) toast.success("Business approved", { description: "The owner has been notified." });
          else toast.error(r.error);
        })
      }
    >
      <Check /> Approve
    </Button>
  );
}
