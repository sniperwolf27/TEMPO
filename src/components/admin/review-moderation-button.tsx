"use client";

import { useTransition } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { setReviewHidden } from "@/actions/reviews";
import { Button } from "@/components/ui/button";

export function ReviewModerationButton({ id, hidden }: { id: string; hidden: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="secondary"
      loading={pending}
      onClick={() =>
        start(async () => {
          const result = await setReviewHidden(id, !hidden);
          if (result.ok) toast.success(result.message);
          else toast.error(result.error);
        })
      }
    >
      {hidden ? <Eye /> : <EyeOff />} {hidden ? "Mostrar" : "Ocultar"}
    </Button>
  );
}
