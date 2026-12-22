import { Star } from "lucide-react";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ReviewRow = {
  id: string;
  author_name: string;
  service_name: string;
  rating: number;
  comment: string;
  is_hidden: boolean;
  created_at: string;
  business_name?: string;
};

export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("flex gap-0.5", className)} aria-label={`${rating} de 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn("size-3.5", n <= rating ? "fill-warning-solid text-warning-solid" : "text-border")} />
      ))}
    </span>
  );
}

export function ReviewList({ reviews, action }: { reviews: ReviewRow[]; action?: (r: ReviewRow) => React.ReactNode }) {
  if (!reviews.length) {
    return (
      <p className="rounded-2xl border border-dashed border-border p-8 text-center text-callout text-muted-foreground">
        Aún no hay opiniones. Después de cada cita completada, Tempo le pide al cliente su valoración por correo.
      </p>
    );
  }
  return (
    <ul className="grid gap-3">
      {reviews.map((r) => (
        <li key={r.id} className={cn("rounded-2xl border border-border-subtle bg-surface p-4 shadow-card", r.is_hidden && "opacity-60")}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Stars rating={r.rating} />
              <div className="mt-1 text-footnote text-secondary-foreground">
                {r.author_name} · {r.service_name}
                {r.business_name && ` · ${r.business_name}`} · {timeAgo(r.created_at)}
                {r.is_hidden && " · oculta"}
              </div>
            </div>
            {action?.(r)}
          </div>
          {r.comment && <p className="mt-2 text-callout">“{r.comment}”</p>}
        </li>
      ))}
    </ul>
  );
}
