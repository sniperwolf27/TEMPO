import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SearchX } from "lucide-react";
import { BusinessCard, BusinessCardSkeleton } from "@/components/business/business-card";
import { SearchBar } from "@/components/business/search-bar";
import { CategoryIcon } from "@/components/category-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { getCategories, searchBusinesses } from "@/lib/queries/public";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Explorar negocios" };

export default function BusinessesPage({ searchParams }: PageProps<"/businesses">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-title-1">Explorar</h1>
      <p className="mt-1 text-body text-secondary-foreground">Encuentra un negocio y reserva una cita en segundos.</p>
      <Suspense fallback={<ResultsSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/businesses">["searchParams"] }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const category = typeof sp.category === "string" ? sp.category : undefined;
  const [categories, results] = await Promise.all([getCategories(), searchBusinesses({ q, category })]);
  const active = categories.find((c) => c.slug === category);

  const href = (slug?: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (slug) p.set("category", slug);
    const s = p.toString();
    return s ? `/businesses?${s}` : "/businesses";
  };

  return (
    <>
      <SearchBar key={q} defaultValue={q} category={category} size="md" className="mt-6 max-w-xl" />
      <nav aria-label="Categorías" className="scrollbar-none -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Chip href={href()} active={!category}>Todas</Chip>
        {categories.map((c) => (
          <Chip key={c.id} href={href(c.slug)} active={c.slug === category}>
            <CategoryIcon name={c.icon} className="size-3.5" />
            {c.name}
          </Chip>
        ))}
      </nav>

      <div className="mt-8 mb-4 text-subhead text-muted-foreground" aria-live="polite">
        {results.length} {results.length === 1 ? "resultado" : "resultados"}
        {active ? ` en ${active.name}` : ""}
        {q ? ` para “${q}”` : ""}
      </div>

      {results.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No encontramos negocios"
          description="Prueba con otra búsqueda o explora todas las categorías."
          action={
            <Button asChild variant="secondary">
              <Link href="/businesses">Quitar filtros</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((b) => (
            <BusinessCard key={b.id} business={b} />
          ))}
        </div>
      )}
    </>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-subhead font-medium transition-colors focus-ring",
        active ? "bg-foreground text-background" : "bg-surface text-secondary-foreground ring-1 ring-border-subtle hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}

function ResultsSkeleton() {
  return (
    <>
      <div className="mt-6 h-11 max-w-xl animate-shimmer rounded-full bg-fill" />
      <div className="mt-5 flex gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-8 w-24 animate-shimmer rounded-full bg-fill" />
        ))}
      </div>
      <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <BusinessCardSkeleton key={i} />
        ))}
      </div>
    </>
  );
}
