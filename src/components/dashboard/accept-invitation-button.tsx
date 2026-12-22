"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { acceptInvitation } from "@/actions/team";
import { Button } from "@/components/ui/button";

export function AcceptInvitationButton({ token }: { token: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="lg"
      className="mt-6 w-full"
      loading={pending}
      onClick={() =>
        start(async () => {
          const result = await acceptInvitation(token);
          if (result && !result.ok) toast.error(result.error);
        })
      }
    >
      Aceptar invitación
    </Button>
  );
}
