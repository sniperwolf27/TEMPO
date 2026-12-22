"use client";

import { useState, useTransition } from "react";
import { CalendarSync, Copy, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { resetCalendarFeed } from "@/actions/business";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Private subscription link for Google / Apple / Outlook calendars. */
export function CalendarSyncCard({ businessId, hasFeed }: { businessId: string; hasFeed: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const generate = () =>
    start(async () => {
      const result = await resetCalendarFeed(businessId);
      if (result.ok && result.data) {
        setUrl(result.data.url);
        toast.success(hasFeed ? "Enlace nuevo creado. El anterior dejó de funcionar." : "Enlace creado");
      } else if (!result.ok) toast.error(result.error);
    });

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Sincronizar con tu calendario</CardTitle>
          <CardDescription>
            Ve las citas del negocio en Google Calendar, el calendario del iPhone u Outlook. Se actualiza solo (cada pocas horas,
            según la aplicación). El enlace es personal: no lo compartas.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4">
        {url ? (
          <>
            <div className="flex items-center gap-2">
              <input readOnly value={url} aria-label="Enlace del calendario" onFocus={(e) => e.target.select()} className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-footnote" />
              <Button
                variant="secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(url);
                  toast.success("Enlace copiado");
                }}
              >
                <Copy /> Copiar
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="secondary" size="sm">
                <a href={url.replace(/^https?:/, "webcal:")}>Abrir en iPhone / Mac</a>
              </Button>
              <Button asChild variant="secondary" size="sm">
                <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(url.replace(/^https?:/, "webcal:"))}`} target="_blank" rel="noreferrer">
                  Añadir a Google Calendar
                </a>
              </Button>
            </div>
            <p className="text-footnote text-muted-foreground">
              En Google Calendar en el ordenador también puedes ir a «Otros calendarios» → «Desde URL» y pegar el enlace.
            </p>
          </>
        ) : (
          <div>
            <Button onClick={generate} loading={pending}>
              {hasFeed ? <RefreshCw /> : <CalendarSync />} {hasFeed ? "Crear un enlace nuevo" : "Crear enlace"}
            </Button>
            {hasFeed && (
              <p className="mt-2 text-footnote text-muted-foreground">
                Ya tienes un enlace activo. Por seguridad no lo mostramos de nuevo; crea uno nuevo si lo perdiste (el anterior dejará de funcionar).
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
