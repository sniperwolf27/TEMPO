import Link from "next/link";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PublicService } from "@/lib/queries/public";
import { formatDuration, formatPrice } from "@/lib/format";

export function ServiceList({ services, slug, currency }: { services: PublicService[]; slug: string; currency: string }) {
  const groups = new Map<string, PublicService[]>();
  for (const s of services) {
    const key = s.category || "Servicios";
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return (
    <div className="grid gap-8">
      {[...groups.entries()].map(([group, items]) => (
        <div key={group}>
          {groups.size > 1 && <h3 className="mb-2 text-footnote font-semibold tracking-wide text-muted-foreground uppercase">{group}</h3>}
          <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
            {items.map((s) => (
              <li key={s.id} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-surface-sunken">
                <div className="min-w-0 flex-1">
                  <Link href={`/b/${slug}/services/${s.id}`} className="text-headline hover:text-primary focus-ring rounded">
                    {s.name}
                  </Link>
                  {s.description && <p className="mt-0.5 line-clamp-2 text-subhead text-secondary-foreground">{s.description}</p>}
                  <div className="mt-1.5 flex items-center gap-3 text-footnote text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" aria-hidden /> {formatDuration(s.duration_minutes)}
                    </span>
                    <span className="font-medium text-foreground tabular">{formatPrice(s.price_cents, currency)}</span>
                  </div>
                </div>
                <Button asChild size="sm" variant="tinted">
                  <Link href={`/b/${slug}/book?service=${s.id}`} aria-label={`Reservar ${s.name}`}>
                    Reservar
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
