"use client";

import { useTransition } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { sendTestEmail } from "@/actions/admin";
import { Button } from "@/components/ui/button";

export function TestEmailButton({ disabled }: { disabled?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="secondary"
      disabled={disabled}
      loading={pending}
      onClick={() =>
        start(async () => {
          const result = await sendTestEmail();
          if (result.ok) toast.success(result.message);
          else toast.error(result.error, { duration: 10_000 });
        })
      }
    >
      <Send /> Enviar correo de prueba
    </Button>
  );
}
