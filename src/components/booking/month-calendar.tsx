"use client";

import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, isSameMonth, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { capitalize, format } from "@/lib/format";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Month grid operating on plain calendar dates (yyyy-MM-dd), so it is
 * independent of the viewer's time zone. `availability` maps dates to the
 * number of open slots; days without slots are disabled.
 */
export function MonthCalendar({
  month,
  onMonthChange,
  selected,
  onSelect,
  today,
  minMonth,
  maxMonth,
  availability,
  loading,
}: {
  month: string; // yyyy-MM
  onMonthChange: (month: string) => void;
  selected: string | null;
  onSelect: (date: string) => void;
  today: string;
  minMonth: string;
  maxMonth: string;
  availability: Record<string, number> | null;
  loading?: boolean;
}) {
  const monthDate = parseISO(`${month}-01`);
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(monthDate), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 }),
  });
  const go = (delta: number) => onMonthChange(format(addMonths(monthDate, delta), "yyyy-MM"));

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-headline" aria-live="polite">{capitalize(format(monthDate, "MMMM 'de' yyyy"))}</h3>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => go(-1)} disabled={month <= minMonth} aria-label="Mes anterior">
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => go(1)} disabled={month >= maxMonth} aria-label="Mes siguiente">
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-busy={loading}>
        {["L", "M", "X", "J", "V", "S", "D"].map((d, i) => (
          <div key={i} className="pb-2 text-caption font-semibold text-muted-foreground" aria-hidden>
            {d}
          </div>
        ))}
        {days.map((d) => {
          const key = format(d, "yyyy-MM-dd");
          const inMonth = isSameMonth(d, monthDate);
          const count = availability?.[key] ?? 0;
          const past = key < today;
          const available = inMonth && !past && count > 0;
          const isSelected = key === selected;
          return (
            <div key={key} className="flex justify-center">
              {inMonth ? (
                <button
                  type="button"
                  disabled={!available || loading}
                  onClick={() => onSelect(key)}
                  aria-pressed={isSelected}
                  aria-label={`${format(d, "EEEE d 'de' MMMM")}${available ? `, ${count} horarios disponibles` : ", sin disponibilidad"}`}
                  className={cn(
                    "relative flex size-10 cursor-pointer flex-col items-center justify-center rounded-full text-callout tabular transition-colors focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none sm:size-11",
                    isSelected
                      ? "bg-primary font-semibold text-primary-foreground"
                      : available
                        ? "font-medium text-foreground hover:bg-primary-tint hover:text-primary"
                        : "cursor-default text-muted-foreground/50",
                    key === today && !isSelected && "text-primary",
                    loading && "animate-shimmer",
                  )}
                >
                  {format(d, "d")}
                  {available && !isSelected && <span aria-hidden className="absolute bottom-1 size-1 rounded-full bg-primary/70" />}
                </button>
              ) : (
                <span className="size-10 sm:size-11" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
