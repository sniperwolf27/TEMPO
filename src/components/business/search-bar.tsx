import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

/** Plain GET form — works without JavaScript and keeps results shareable. */
export function SearchBar({
  defaultValue,
  category,
  className,
  size = "lg",
  autoFocus,
}: {
  defaultValue?: string;
  category?: string;
  className?: string;
  size?: "md" | "lg";
  autoFocus?: boolean;
}) {
  return (
    <form action="/businesses" role="search" className={cn("relative w-full", className)}>
      {category && <input type="hidden" name="category" value={category} />}
      <label htmlFor="q" className="sr-only">
        Buscar negocios
      </label>
      <Search
        aria-hidden
        className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground", size === "lg" ? "left-5 size-5" : "left-4 size-4")}
      />
      <input
        id="q"
        name="q"
        type="search"
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        placeholder="Busca barberías, dentistas, entrenadores, ciudades…"
        className={cn(
          "w-full rounded-full border border-border bg-surface text-foreground shadow-card transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-ring/60 focus-visible:outline-none",
          size === "lg" ? "h-14 pr-32 pl-13 text-body" : "h-11 pr-24 pl-11 text-callout",
        )}
      />
      <button
        type="submit"
        className={cn(
          "absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded-full bg-primary font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-ring",
          size === "lg" ? "h-11 px-6 text-callout" : "h-8 px-4 text-subhead",
        )}
      >
        Buscar
      </button>
    </form>
  );
}
