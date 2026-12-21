import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Simple previous/next pagination that preserves the current query string. */
export function Pagination({
  page,
  pageSize,
  total,
  basePath,
  params,
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath: string;
  params: Record<string, string | string[] | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (typeof v === "string" && v && k !== "page" && k !== "id") sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    return sp.size ? `${basePath}?${sp}` : basePath;
  };
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav aria-label="Paginación" className="mt-5 flex items-center justify-between gap-3">
      <p className="text-subhead text-muted-foreground tabular">
        {from}–{to} de {total.toLocaleString("es-MX")}
      </p>
      <div className="flex gap-2">
        <Link
          href={href(page - 1)}
          aria-disabled={page <= 1}
          className={cn(buttonVariants({ variant: "secondary", size: "sm" }), page <= 1 && "pointer-events-none opacity-40")}
          scroll={false}
        >
          <ChevronLeft /> Anterior
        </Link>
        <Link
          href={href(page + 1)}
          aria-disabled={page >= pages}
          className={cn(buttonVariants({ variant: "secondary", size: "sm" }), page >= pages && "pointer-events-none opacity-40")}
          scroll={false}
        >
          Siguiente <ChevronRight />
        </Link>
      </div>
    </nav>
  );
}
