"use client";

import { useState } from "react";
import { CalendarPlus, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { googleCalendarUrl } from "@/lib/ics";
import { cn } from "@/lib/utils";

export type CalendarEvent = { title: string; start: string; end: string; location?: string; details?: string };

function outlookUrl(e: CalendarEvent) {
  const p = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: e.title,
    startdt: new Date(e.start).toISOString(),
    enddt: new Date(e.end).toISOString(),
  });
  if (e.location) p.set("location", e.location);
  if (e.details) p.set("body", e.details);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${p}`;
}

function platform(): "ios" | "android" | "other" {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "other";
}

/**
 * Lets people add an appointment to the calendar they use. iPhone: a real
 * text/calendar URL opens the system "Add to Calendar" sheet. Android: Google
 * Calendar's link opens the app with the event filled in (Android has no
 * built-in handler for .ics files). Outlook and a plain .ics file cover the rest.
 */
export function AddToCalendarDialog({
  open,
  onOpenChange,
  icsUrl,
  event,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icsUrl: string;
  event: CalendarEvent;
}) {
  const os = open ? platform() : "other";
  const absoluteIcs = typeof window === "undefined" ? icsUrl : new URL(icsUrl, window.location.origin).toString();
  const options = [
    { key: "apple", label: "Calendario de Apple", hint: "iPhone, iPad y Mac", href: absoluteIcs, newTab: false },
    { key: "google", label: "Google Calendar", hint: "Android y web", href: googleCalendarUrl({ ...event, description: event.details }), newTab: true },
    { key: "outlook", label: "Outlook", hint: "Outlook.com y Hotmail", href: outlookUrl(event), newTab: true },
  ];
  const first = os === "ios" ? "apple" : os === "android" ? "google" : null;
  const ordered = first ? [...options.filter((o) => o.key === first), ...options.filter((o) => o.key !== first)] : options;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Añadir al calendario</DialogTitle>
          <DialogDescription>Elige el calendario que usas en este dispositivo.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {ordered.map((o, i) => (
            <a
              key={o.key}
              href={o.href}
              {...(o.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              onClick={() => setTimeout(() => onOpenChange(false), 300)}
              className={cn(
                "flex min-h-14 items-center justify-between gap-3 rounded-2xl px-4 py-3 ring-1 ring-border-subtle transition-colors",
                i === 0 && first ? "bg-primary-tint ring-primary/40" : "bg-surface hover:bg-fill/50",
              )}
            >
              <span>
                <span className="block text-callout font-medium">{o.label}</span>
                <span className="block text-footnote text-muted-foreground">{o.hint}</span>
              </span>
              {i === 0 && first && <span className="text-footnote font-medium text-primary">Recomendado</span>}
            </a>
          ))}
          <a
            href={absoluteIcs}
            download="cita.ics"
            onClick={() => setTimeout(() => onOpenChange(false), 300)}
            className="flex min-h-12 items-center gap-2 rounded-2xl px-4 py-3 text-subhead text-secondary-foreground hover:bg-fill/50"
          >
            <Download className="size-4" /> Descargar archivo .ics (otros calendarios)
          </a>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AddToCalendarButton({
  icsUrl,
  event,
  className,
  variant = "secondary",
  size = "lg",
}: {
  icsUrl: string;
  event: CalendarEvent;
  className?: string;
  variant?: "secondary" | "primary";
  size?: "lg" | "xl" | "md";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size={size} variant={variant} className={className} onClick={() => setOpen(true)}>
        <CalendarPlus /> Añadir al calendario
      </Button>
      <AddToCalendarDialog open={open} onOpenChange={setOpen} icsUrl={icsUrl} event={event} />
    </>
  );
}
