import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { signOut } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Cuenta desactivada" };

export default function SuspendedPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo className="mb-10" />
      <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-destructive-tint text-destructive">
        <ShieldAlert className="size-7" />
      </div>
      <h1 className="text-title-2">Tu cuenta está desactivada</h1>
      <p className="mt-2 max-w-sm text-callout text-secondary-foreground">
        Un administrador de la plataforma desactivó esta cuenta. Si crees que es un error, contacta con soporte.
      </p>
      <form action={signOut} className="mt-6">
        <Button type="submit" variant="secondary">Cerrar sesión</Button>
      </form>
    </div>
  );
}
