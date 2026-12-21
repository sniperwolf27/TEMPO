import { WEEKDAYS, WEEKDAY_ORDER } from "@/lib/constants";
import { formatTimeOfDay } from "@/lib/format";

export function HoursList({ hours }: { hours: { weekday: number; opens_at: string; closes_at: string }[] }) {
  return (
    <dl className="grid gap-2 text-callout">
      {WEEKDAY_ORDER.map((d) => {
        const h = hours.find((x) => x.weekday === d);
        return (
          <div key={d} className="flex justify-between gap-4">
            <dt className="text-secondary-foreground">{WEEKDAYS[d]}</dt>
            <dd className={h ? "tabular" : "text-muted-foreground"}>
              {h ? `${formatTimeOfDay(h.opens_at)} – ${formatTimeOfDay(h.closes_at)}` : "Cerrado"}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
