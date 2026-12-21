import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, BarChart3, BellRing, CalendarRange, Clock3, Globe2, ShieldCheck, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPlatformPublicSettings } from "@/lib/queries/public";

export const metadata: Metadata = {
  title: "Tempo para negocios",
  description: "Reservas en línea, horarios del equipo, un calendario compartido y estadísticas para negocios que trabajan con citas.",
};

const FEATURES = [
  { icon: Globe2, title: "Tu propia página de reservas", text: "Tus clientes eligen un servicio, un profesional (o cualquiera disponible) y una hora que de verdad está libre." },
  { icon: CalendarRange, title: "Un calendario pensado para equipos", text: "Vistas de día, semana y mes con todo el equipo lado a lado. Arrastra para cambiar una cita; haz clic para reservar." },
  { icon: UsersRound, title: "Horarios del equipo", text: "Horario laboral, descansos, días libres y quién hace qué. La disponibilidad se actualiza al instante en todas partes." },
  { icon: ShieldCheck, title: "Sin reservas duplicadas", text: "Cada reserva se comprueba en la propia base de datos, así que dos clientes nunca pueden tomar el mismo horario." },
  { icon: BellRing, title: "Políticas que se cumplen solas", text: "Antelación mínima, ventana de reservas, límites para cancelar o cambiar y confirmación manual opcional." },
  { icon: BarChart3, title: "Conoce tus números", text: "Ingresos, tasas de asistencia y de ausencias, horas pico, servicios populares y rendimiento del equipo." },
];

// Data is read per request (and cached), never at build time: the database
// is not reachable while the app is being built on Railway.
export default function ForBusinessPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <ForBusinessPageContent />
    </Suspense>
  );
}

function PageFallback() {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-16 pb-14 sm:px-6 sm:pt-24">
      <div className="mx-auto h-5 w-40 animate-shimmer rounded-full bg-fill" />
      <div className="mx-auto mt-4 h-28 animate-shimmer rounded-3xl bg-fill" />
      <div className="mx-auto mt-8 h-12 w-72 animate-shimmer rounded-full bg-fill" />
    </div>
  );
}

async function ForBusinessPageContent() {
  await connection();
  const settings = await getPlatformPublicSettings();
  const open = settings?.allow_business_signup ?? true;
  return (
    <>
      <section className="mx-auto max-w-4xl px-4 pt-16 pb-14 text-center sm:px-6 sm:pt-24">
        <p className="text-subhead font-semibold text-primary">Tempo para negocios</p>
        <h1 className="mt-3 text-[2.5rem] leading-[1.08] font-semibold tracking-tight text-balance sm:text-[3.5rem]">
          Llena tu agenda. <span className="text-secondary-foreground">No tu bandeja de entrada.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-title-3 font-normal text-secondary-foreground">
          Reservas en línea, horarios del equipo y un calendario compartido para salones, clínicas, estudios y cualquier negocio que funcione con citas.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {open ? (
            <Button asChild size="xl">
              <Link href="/register?type=business">Crea tu negocio <ArrowRight /></Link>
            </Button>
          ) : (
            <p className="rounded-full bg-fill px-4 py-2 text-callout text-secondary-foreground">El registro de nuevos negocios está pausado por ahora.</p>
          )}
          <Button asChild size="xl" variant="secondary">
            <Link href="/businesses">Ver negocios en Tempo</Link>
          </Button>
        </div>
        {open && settings?.require_business_approval && (
          <p className="mt-4 text-footnote text-muted-foreground">Revisamos los nuevos negocios antes de publicarlos. Mientras tanto, puedes dejarlo todo configurado.</p>
        )}
      </section>

      <section className="border-y border-border-subtle bg-surface">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-x-10 gap-y-12 px-4 py-16 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 lg:px-8">
          {FEATURES.map((f) => (
            <div key={f.title}>
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary-tint text-primary">
                <f.icon className="size-5" strokeWidth={1.9} />
              </span>
              <h2 className="mt-4 text-title-3">{f.title}</h2>
              <p className="mt-1.5 text-callout text-secondary-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
        <h2 className="text-center text-title-1">Listo en tres pasos</h2>
        <ol className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            ["Crea tu negocio", "Nombre, categoría, zona horaria y moneda. La dirección de tu página de reservas queda reservada al instante."],
            ["Añade servicios y tu equipo", "Define precios, duraciones y tiempos de margen, y elige quién ofrece cada servicio y cuándo trabaja."],
            ["Comparte tu enlace", "Tus clientes reservan 24/7. Tú confirmas, reprogramas y lo controlas todo desde el panel."],
          ].map(([title, text], i) => (
            <li key={title} className="rounded-3xl border border-border-subtle bg-surface p-6 shadow-card">
              <span className="flex size-8 items-center justify-center rounded-full bg-foreground text-subhead font-semibold text-background">{i + 1}</span>
              <h3 className="mt-4 text-headline">{title}</h3>
              <p className="mt-1 text-callout text-secondary-foreground">{text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12 flex items-center justify-center gap-2 text-subhead text-muted-foreground">
          <Clock3 className="size-4" /> Agenda con zonas horarias, accesible con teclado y pensada primero para el móvil.
        </div>
      </section>
    </>
  );
}
