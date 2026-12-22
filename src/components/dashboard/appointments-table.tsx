"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatInZone, formatMoney } from "@/lib/format";
import type { StaffAppointment } from "@/lib/queries/business";
import { cn } from "@/lib/utils";
import { AppointmentSheet } from "./appointment-sheet";
import type { TeamOption } from "./staff-reschedule-dialog";

export function AppointmentsTable({
  rows,
  focused,
  timezone,
  businessId,
  team,
  nowMs,
}: {
  rows: StaffAppointment[];
  focused: StaffAppointment | null;
  timezone: string;
  businessId: string;
  team: TeamOption[];
  nowMs: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(
    focused?.id ?? null,
  );
  const selected =
    rows.find((r) => r.id === selectedId) ??
    (focused?.id === selectedId ? focused : null);

  const close = (open: boolean) => {
    if (open) return;
    setSelectedId(null);
    if (params.get("id")) {
      const next = new URLSearchParams(params.toString());
      next.delete("id");
      router.replace(next.size ? `${pathname}?${next}` : pathname, {
        scroll: false,
      });
    }
  };

  return (
    <>
      {rows.length > 0 && (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card md:block">
            <table className="w-full text-callout">
              <thead className="bg-surface-sunken text-left text-footnote text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-medium">Cuándo</th>
                  <th className="px-3 py-3 font-medium">Cliente</th>
                  <th className="px-3 py-3 font-medium">Servicio</th>
                  <th className="hidden px-3 py-3 font-medium lg:table-cell">
                    Profesional
                  </th>
                  <th className="px-3 py-3 text-right font-medium">Precio</th>
                  <th className="px-5 py-3 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr
                    key={a.id}
                    tabIndex={0}
                    onClick={() => setSelectedId(a.id)}
                    onKeyDown={(e) =>
                      (e.key === "Enter" || e.key === " ") &&
                      (e.preventDefault(), setSelectedId(a.id))
                    }
                    className={cn(
                      "cursor-pointer border-t border-border-subtle transition-colors hover:bg-fill/30 focus-visible:bg-fill/40 focus-visible:outline-none",
                      selectedId === a.id && "bg-primary-tint/50",
                    )}
                  >
                    <td className="px-5 py-3 whitespace-nowrap">
                      <div className="font-medium">
                        {formatInZone(a.starts_at, timezone, "EEE d MMM")}
                      </div>
                      <div className="text-footnote text-muted-foreground tabular">
                        {formatInZone(a.starts_at, timezone, "h:mm")}–
                        {formatInZone(a.ends_at, timezone, "h:mm a")}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium">{a.customer?.full_name}</div>
                      <div className="max-w-[220px] truncate text-footnote text-muted-foreground">
                        {a.customer?.email ?? a.customer?.phone}
                      </div>
                    </td>
                    <td className="px-3 py-3">{a.service_name}</td>
                    <td className="hidden px-3 py-3 lg:table-cell">
                      <span className="inline-flex items-center gap-2">
                        {a.employee && (
                          <Avatar
                            name={a.employee.full_name}
                            src={a.employee.avatar_url}
                            color={a.employee.color}
                            size="xs"
                          />
                        )}
                        {a.employee?.full_name}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right tabular">
                      {formatMoney(a.price_cents, a.currency)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={a.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <ul className="grid grid-cols-1 gap-2 md:hidden">
            {rows.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(a.id)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-border-subtle bg-surface p-4 text-left shadow-card focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span
                    className="h-11 w-1 shrink-0 rounded-full"
                    style={{ background: a.employee?.color ?? "var(--border)" }}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-callout font-medium">
                        {a.customer?.full_name}
                      </span>
                      <StatusBadge status={a.status} />
                    </div>
                    <div className="truncate text-subhead text-muted-foreground">
                      {formatInZone(
                        a.starts_at,
                        timezone,
                        "EEE d MMM · h:mm a",
                      )}{" "}
                      · {a.service_name}
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <AppointmentSheet
        appointment={selected}
        onOpenChange={close}
        timezone={timezone}
        businessId={businessId}
        team={team}
        nowMs={nowMs}
      />
    </>
  );
}
