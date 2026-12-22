import { cn } from "@/lib/utils";

export type BarListItem = { key: string; label: React.ReactNode; value: number; display: string; secondary?: string; color?: string };

/** Ranked horizontal bars with the value at the tip. Plain HTML: readable, accessible, no legend needed. */
export function BarList({ items, className, emptyLabel = "Aún no hay nada que mostrar." }: { items: BarListItem[]; className?: string; emptyLabel?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0) return <p className="py-6 text-center text-callout text-muted-foreground">{emptyLabel}</p>;
  return (
    <ul className={cn("grid gap-3", className)}>
      {items.map((item) => (
        <li key={item.key} className="grid gap-1.5" title={`${typeof item.label === "string" ? item.label : ""} ${item.display}`.trim()}>
          <div className="flex items-baseline justify-between gap-3 text-subhead">
            <span className="min-w-0 truncate font-medium">{item.label}</span>
            <span className="shrink-0 tabular text-secondary-foreground">
              {item.display}
              {item.secondary && <span className="ml-2 text-muted-foreground">{item.secondary}</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-fill/70">
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.max(2, (item.value / max) * 100)}%`, background: item.color ?? "var(--primary)" }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
