import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, CalendarCheck2, Clock3, ShieldCheck, Sparkles } from "lucide-react";
import { BusinessCard } from "@/components/business/business-card";
import { SearchBar } from "@/components/business/search-bar";
import { CategoryIcon } from "@/components/category-icon";
import { Button } from "@/components/ui/button";
import { getCategories, getFeaturedBusinesses } from "@/lib/queries/public";

// Data is read per request (and cached), never at build time: the database
// is not reachable while the app is being built on Railway.
export default function HomePage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <HomePageContent />
    </Suspense>
  );
}

function PageFallback() {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24 lg:px-8">
      <div className="mx-auto h-6 w-56 animate-shimmer rounded-full bg-fill" />
      <div className="mx-auto mt-6 h-24 max-w-3xl animate-shimmer rounded-3xl bg-fill" />
      <div className="mx-auto mt-9 h-14 max-w-2xl animate-shimmer rounded-full bg-fill" />
      <div className="mt-16 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="h-32 animate-shimmer rounded-2xl bg-fill" />
        ))}
      </div>
    </div>
  );
}

async function HomePageContent() {
  await connection();
  const [categories, featured] = await Promise.all([getCategories(), getFeaturedBusinesses(6)]);

  return (
    <>
      <section className="mx-auto max-w-7xl px-4 pt-16 pb-14 text-center sm:px-6 sm:pt-24 lg:px-8">
        <p className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-footnote font-medium text-secondary-foreground shadow-card ring-1 ring-border-subtle">
          <Sparkles className="size-3.5 text-primary" /> Reserva en menos de un minuto
        </p>
        <h1 className="mx-auto mt-6 max-w-3xl text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.03em] text-balance sm:text-[3.5rem]">
          Cada cita,
          <br className="hidden sm:block" /> maravillosamente simple.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-[1.0625rem] text-secondary-foreground text-balance sm:text-[1.1875rem]">
          Descubre barberías, salones, clínicas, estudios y entrenadores cerca de ti, y reserva justo a la hora que te conviene.
        </p>
        <SearchBar className="mx-auto mt-9 max-w-2xl" />
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {categories.slice(0, 6).map((c) => (
            <Link
              key={c.id}
              href={`/businesses?category=${c.slug}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3.5 py-1.5 text-subhead text-secondary-foreground ring-1 ring-border-subtle transition-colors hover:text-foreground focus-ring"
            >
              <CategoryIcon name={c.icon} className="size-3.5" />
              {c.name}
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8" aria-labelledby="browse-categories">
        <div className="mb-6 flex items-end justify-between">
          <h2 id="browse-categories" className="text-title-2">
            Explora por categoría
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/businesses?category=${c.slug}`}
              className="group rounded-2xl border border-border-subtle bg-surface p-4 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-popover focus-ring"
            >
              <div className="flex size-10 items-center justify-center rounded-xl bg-fill text-foreground transition-colors group-hover:bg-primary-tint group-hover:text-primary">
                <CategoryIcon name={c.icon} className="size-5" />
              </div>
              <div className="mt-4 text-headline">{c.name}</div>
              <div className="mt-0.5 text-footnote text-muted-foreground">
                {c.business_count} {c.business_count === 1 ? "negocio" : "negocios"}
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8" aria-labelledby="featured">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 id="featured" className="text-title-2">
              Populares en Tempo
            </h2>
            <p className="mt-1 text-callout text-secondary-foreground">Negocios que aceptan reservas en línea en Tempo.</p>
          </div>
          <Button asChild variant="ghost" size="sm" className="shrink-0">
            <Link href="/businesses">
              Ver todos <ArrowRight />
            </Link>
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((b) => (
            <BusinessCard key={b.id} business={b} />
          ))}
        </div>
      </section>

      <section className="border-y border-border-subtle bg-surface">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-3 lg:px-8">
          {[
            { icon: CalendarCheck2, title: "Disponibilidad en tiempo real", text: "Solo ves los horarios que de verdad están libres, calculados con la agenda de cada profesional." },
            { icon: Clock3, title: "Cambia tu cita en un toque", text: "Los planes cambian. Mueve o cancela tu reserva tú mismo, según la política de cada negocio." },
            { icon: ShieldCheck, title: "Privacidad desde el diseño", text: "Tus datos solo se comparten con los negocios en los que reservas." },
          ].map((f) => (
            <div key={f.title}>
              <f.icon className="size-7 text-primary" strokeWidth={1.75} />
              <h3 className="mt-4 text-title-3">{f.title}</h3>
              <p className="mt-1.5 text-callout text-secondary-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-foreground px-8 py-12 text-background sm:flex-row sm:items-center sm:px-12">
          <div>
            <h2 className="text-title-1">¿Tu negocio funciona con citas?</h2>
            <p className="mt-2 max-w-lg text-body opacity-70">
              Servicios, horarios del equipo, reservas en línea y estadísticas, listos en minutos.
            </p>
          </div>
          <Button asChild size="lg" className="bg-background text-foreground hover:bg-background/90">
            <Link href="/for-business">
              Más información <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
