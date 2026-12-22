import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-fill text-secondary-foreground">
        <Compass className="size-6" strokeWidth={1.75} />
      </span>
      <p className="mt-4 text-subhead font-semibold text-primary">404</p>
      <h1 className="mt-1 text-title-1">Esta página no está disponible</h1>
      <p className="mt-2 max-w-sm text-callout text-secondary-foreground">
        Puede que el enlace esté roto o que la página se haya movido o ya no exista.
      </p>
      <div className="mt-6 flex gap-3">
        <Button asChild>
          <Link href="/">Ir al inicio</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/businesses">Explorar negocios</Link>
        </Button>
      </div>
    </main>
  );
}
