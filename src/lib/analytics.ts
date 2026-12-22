import { parseISO, startOfMonth, startOfWeek } from "date-fns";
import { format } from "@/lib/format";

type Daily = { day: string; appointments: number; completed: number; cancelled: number; revenue_cents: number };
type Metric = "appointments" | "revenue";

/**
 * Turn the per-day analytics series into chart columns, bucketing by week or
 * month for long ranges so columns stay legible.
 */
export function bucketSeries(daily: Daily[], metric: Metric) {
  const grain = daily.length <= 35 ? "day" : daily.length <= 120 ? "week" : "month";
  const buckets = new Map<string, { start: Date; end: Date; value: number }>();
  for (const d of daily) {
    const date = parseISO(d.day);
    const start = grain === "day" ? date : grain === "week" ? startOfWeek(date, { weekStartsOn: 1 }) : startOfMonth(date);
    const key = format(start, "yyyy-MM-dd");
    const value = metric === "revenue" ? d.revenue_cents / 100 : d.appointments;
    const b = buckets.get(key);
    if (b) {
      b.value += value;
      b.end = date;
    } else buckets.set(key, { start, end: date, value });
  }
  return {
    grain,
    /** Spanish noun for the bucket size, for "por día/semana/mes". */
    per: grain === "day" ? "día" : grain === "week" ? "semana" : "mes",
    data: [...buckets.entries()].map(([key, b]) => ({
      key,
      value: Math.round(b.value * 100) / 100,
      label: grain === "month" ? format(b.start, "MMM") : format(b.start, "d MMM"),
      detail:
        grain === "day"
          ? format(b.start, "EEE d MMM")
          : grain === "week"
            ? `Semana del ${format(b.start, "d MMM")}`
            : format(b.start, "MMMM 'de' yyyy"),
    })),
  };
}
