"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shared fallback for segment error boundaries (error.tsx). */
export function RouteError({
  error,
  retry,
  homeHref = "/",
  homeLabel = "Ir al inicio",
}: {
  error: unknown;
  retry: () => void;
  homeHref?: string;
  homeLabel?: string;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-destructive-tint text-destructive">
        <AlertTriangle className="size-6" strokeWidth={1.75} />
      </span>
      <h1 className="mt-4 text-title-3">Algo salió mal</h1>
      <p className="mt-1.5 text-callout text-secondary-foreground">
        No pudimos cargar esta página. Tus datos están a salvo: inténtalo de nuevo y, si sigue pasando, contacta con soporte.
      </p>
      {digest && <p className="mt-3 font-mono text-caption text-muted-foreground">Referencia: {digest}</p>}
      <div className="mt-6 flex gap-3">
        <Button onClick={() => retry()}>
          <RotateCw /> Reintentar
        </Button>
        <Button asChild variant="secondary">
          <Link href={homeHref}>{homeLabel}</Link>
        </Button>
      </div>
    </div>
  );
}
