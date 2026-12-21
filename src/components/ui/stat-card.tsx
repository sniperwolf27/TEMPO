import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  delta,
  className,
}: {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  hint?: React.ReactNode;
  /** Fractional change versus previous period, e.g. 0.12 for +12%. */
  delta?: number | null;
  className?: string;
}) {
  return (
    <div className={cn("rounded-2xl border border-border-subtle bg-surface p-5 shadow-card", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-subhead font-medium text-secondary-foreground">{label}</span>
        {Icon && <Icon className="size-4 text-muted-foreground" strokeWidth={2} aria-hidden />}
      </div>
      <div className="mt-2 text-title-1 tabular tracking-tight">{value}</div>
      {(hint || (delta !== undefined && delta !== null)) && (
        <div className="mt-1.5 flex items-center gap-2 text-footnote text-muted-foreground">
          {delta !== undefined && delta !== null && Number.isFinite(delta) && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 font-medium",
                delta > 0 ? "text-success" : delta < 0 ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {delta > 0 ? <ArrowUpRight className="size-3.5" /> : delta < 0 ? <ArrowDownRight className="size-3.5" /> : null}
              {Math.abs(Math.round(delta * 100))}%
            </span>
          )}
          {hint && <span>{hint}</span>}
        </div>
      )}
    </div>
  );
}

export { StatCard };
