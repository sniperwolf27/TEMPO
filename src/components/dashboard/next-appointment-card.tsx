import Link from "next/link";
import { ChevronRight, Phone } from "lucide-react";
import { WhatsAppIcon } from "@/components/brand-icons";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDuration, formatInZone, formatRelativeDay, uses24h } from "@/lib/format";
import type { StaffAppointment } from "@/lib/queries/business";

/** "en 25 min", "en 2 h", "hoy", "mañana" or "jue 24 dic" — the time itself is shown large. */
function whenLabel(startsAt: string, tz: string, nowMs: number) {
  const minutes = Math.round((new Date(startsAt).getTime() - nowMs) / 60000);
  if (minutes <= 0) return "ahora";
  if (minutes < 60) return `en ${minutes} min`;
  const day = formatRelativeDay(startsAt, tz);
  if (day === "Hoy") return minutes < 180 ? `en ${Math.floor(minutes / 60)} h` : "hoy";
  return day === "Mañana" ? "mañana" : day;
}

/** "hoy", "mañana" or "el jue 24 dic". */
function dayPhrase(startsAt: string, tz: string) {
  const day = formatRelativeDay(startsAt, tz);
  return day === "Hoy" || day === "Mañana" ? day.toLowerCase() : `el ${day}`;
}

/**
 * The first thing a barber sees between clients: who is next, at what time,
 * and one tap to call or message them.
 */
export function NextAppointmentCard({ appointment: a, timezone: tz, nowMs }: { appointment: StaffAppointment; timezone: string; nowMs: number }) {
  const phone = a.customer?.phone?.replace(/[^\d+]/g, "");
  const minutes = Math.round((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000);
  const firstName = a.customer?.full_name.split(" ")[0] ?? "";
  return (
    <section aria-label="Próxima cita" className="mb-6 overflow-hidden rounded-3xl bg-surface shadow-card ring-1 ring-border-subtle">
      <Link href={`/dashboard/appointments?id=${a.id}`} className="flex items-center gap-4 p-5 transition-colors hover:bg-fill/30">
        <div className="shrink-0 text-center">
          <div className="text-[2rem] leading-none font-semibold tracking-tight tabular">
            {formatInZone(a.starts_at, tz, uses24h(tz) ? "HH:mm" : "h:mm")}
          </div>
          {!uses24h(tz) && <div className="mt-0.5 text-footnote text-muted-foreground">{formatInZone(a.starts_at, tz, "a")}</div>}
        </div>
        <span className="h-14 w-1 shrink-0 rounded-full" style={{ background: a.employee?.color ?? "var(--primary)" }} aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="text-footnote font-semibold tracking-wide text-primary uppercase">
            Próxima cita · {whenLabel(a.starts_at, tz, nowMs)}
          </div>
          <div className="mt-0.5 truncate text-title-3">{a.customer?.full_name}</div>
          <div className="truncate text-subhead text-secondary-foreground">
            {a.service_name} · {formatDuration(minutes)}
            {a.employee ? ` · ${a.employee.full_name}` : ""}
          </div>
          {a.status === "pending" && (
            <div className="mt-1.5">
              <StatusBadge status="pending" />
            </div>
          )}
        </div>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
      </Link>
      {phone && (
        <div className="grid grid-cols-2 border-t border-border-subtle">
          <a href={`tel:${phone}`} className="flex h-12 items-center justify-center gap-2 text-subhead font-medium text-primary hover:bg-fill/30">
            <Phone className="size-4" /> Llamar
          </a>
          <a
            href={`https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(
              `Hola ${firstName}, te esperamos ${dayPhrase(a.starts_at, tz)} a las ${formatInZone(a.starts_at, tz, "h:mm a")} para tu ${a.service_name.toLowerCase()}.`,
            )}`}
            target="_blank"
            rel="noreferrer"
            className="flex h-12 items-center justify-center gap-2 border-l border-border-subtle text-subhead font-medium hover:bg-fill/30"
            style={{ color: "#1faa55" }}
          >
            <WhatsAppIcon className="size-4" /> WhatsApp
          </a>
        </div>
      )}
    </section>
  );
}
