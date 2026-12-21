"use client";

import type { Slot } from "@/lib/availability";
import { formatInZone } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Slots grouped into Morning / Afternoon / Evening, shown in the business time zone. */
export function TimeSlots({
  slots,
  timezone,
  selected,
  onSelect,
}: {
  slots: Slot[];
  timezone: string;
  selected: string | null;
  onSelect: (slot: Slot) => void;
}) {
  const groups: { label: string; items: Slot[] }[] = [
    { label: "Morning", items: [] },
    { label: "Afternoon", items: [] },
    { label: "Evening", items: [] },
  ];
  for (const s of slots) {
    const hour = Number(formatInZone(s.start, timezone, "H"));
    groups[hour < 12 ? 0 : hour < 17 ? 1 : 2].items.push(s);
  }
  return (
    <div className="grid gap-6">
      {groups
        .filter((g) => g.items.length)
        .map((g) => (
          <div key={g.label}>
            <h4 className="mb-2.5 text-footnote font-semibold tracking-wide text-muted-foreground uppercase">{g.label}</h4>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {g.items.map((s) => {
                const active = s.start === selected;
                return (
                  <button
                    key={s.start}
                    type="button"
                    onClick={() => onSelect(s)}
                    aria-pressed={active}
                    className={cn(
                      "h-11 cursor-pointer rounded-xl border text-callout font-medium tabular transition-all focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-surface hover:border-primary hover:text-primary",
                    )}
                  >
                    {formatInZone(s.start, timezone, "h:mm a")}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
    </div>
  );
}
