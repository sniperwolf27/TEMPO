import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CalendarSync,
  AtSign,
  MessageCircle,
  Shuffle,
  Smartphone,
  Star,
  UserRoundX,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const FEATURES = [
  {
    icon: BellRing,
    title: "Recordatorios automáticos",
    text: "Cada cliente recibe su confirmación y un recordatorio antes de la cita, con botón para cambiarla o cancelarla. Menos ausencias, sin que tú escribas a nadie.",
  },
  {
    icon: UserRoundX,
    title: "Reservan sin crear cuenta",
    text: "Nombre y teléfono, y listo. Sin descargar apps ni recordar contraseñas: la forma más rápida de que una visita a tu Instagram se convierta en cita.",
  },
  {
    icon: AtSign,
    title: "Tu enlace para Instagram y WhatsApp",
    text: "Una página con tus servicios, precios, fotos, opiniones y horarios libres reales. Ponla en tu bio y compártela por WhatsApp.",
  },
  {
    icon: Shuffle,
    title: "Citas flexibles",
    text: "Tus clientes pueden marcar su cita como flexible. Así, si se te complica el día, la mueves tú y le avisamos al instante.",
  },
  {
    icon: UsersRound,
    title: "Todo tu equipo, desde el móvil",
    text: "Calendario por profesional, horarios, descansos y vacaciones. Invita a tu equipo y sincroniza con Google Calendar o el iPhone.",
  },
  {
    icon: Star,
    title: "Opiniones de clientes reales",
    text: "Después de cada visita pedimos una valoración. Solo puede opinar quien tuvo una cita: tu reputación crece sola.",
  },
];

const STEPS: [string, string][] = [
  ["Crea tu negocio", "Nombre, servicios con precio y duración, y el horario de tu equipo. Te toma 10 minutos."],
  ["Comparte tu enlace", "En la bio de Instagram, en tu estado de WhatsApp o en un código QR en el mostrador."],
  ["Recibe reservas 24/7", "Te avisamos por correo de cada reserva. Tus clientes reciben recordatorios automáticos."],
];

/** Home page: what Tempo does for a business, in its owner's words. */
export function BusinessLanding({ signupOpen, requireApproval }: { signupOpen: boolean; requireApproval: boolean }) {
  return (
    <>
      <section className="mx-auto max-w-4xl px-4 pt-14 pb-12 text-center sm:px-6 sm:pt-24 sm:pb-16">
        <p className="text-subhead font-semibold text-primary">Agenda online para negocios con citas</p>
        <h1 className="mt-3 text-[2.4rem] leading-[1.06] font-semibold tracking-tight text-balance sm:text-[3.6rem]">
          Menos ausencias. Más citas. <span className="text-secondary-foreground">Cero llamadas para agendar.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-[1.1875rem] leading-relaxed text-secondary-foreground">
          Tu enlace de reservas para Instagram y WhatsApp. Tus clientes reservan en segundos, sin descargar nada ni crear cuenta, y
          reciben recordatorios automáticos.
        </p>
        <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          {signupOpen ? (
            <Button asChild size="xl">
              <Link href="/register?type=business">
                Crea tu página de reservas <ArrowRight />
              </Link>
            </Button>
          ) : (
            <p className="rounded-full bg-fill px-4 py-2 text-callout text-secondary-foreground">El registro de nuevos negocios está pausado por ahora.</p>
          )}
          <Button asChild size="xl" variant="secondary">
            <Link href="/businesses">Ver negocios que ya lo usan</Link>
          </Button>
        </div>
        {signupOpen && requireApproval && (
          <p className="mt-4 text-footnote text-muted-foreground">Revisamos cada negocio antes de publicarlo; mientras tanto puedes dejarlo todo listo.</p>
        )}
        <ul className="mx-auto mt-10 flex max-w-2xl flex-wrap justify-center gap-x-6 gap-y-2 text-subhead text-secondary-foreground">
          <li className="flex items-center gap-1.5"><Smartphone className="size-4 text-primary" /> Pensado para el móvil</li>
          <li className="flex items-center gap-1.5"><MessageCircle className="size-4 text-primary" /> Botón de WhatsApp</li>
          <li className="flex items-center gap-1.5"><CalendarSync className="size-4 text-primary" /> Google Calendar</li>
        </ul>
      </section>

      <section id="funciones" className="scroll-mt-20 border-y border-border-subtle bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="mx-auto max-w-2xl text-center text-title-1 text-balance">Lo que hace por ti mientras atiendes</h2>
          <div className="mt-12 grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title}>
                <span className="flex size-11 items-center justify-center rounded-2xl bg-primary-tint text-primary">
                  <f.icon className="size-5" strokeWidth={1.9} />
                </span>
                <h3 className="mt-4 text-title-3">{f.title}</h3>
                <p className="mt-1.5 text-callout text-secondary-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="como-funciona" className="mx-auto max-w-5xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20">
        <h2 className="text-center text-title-1">Listo hoy mismo</h2>
        <ol className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="rounded-3xl border border-border-subtle bg-surface p-6 shadow-card">
              <span className="flex size-8 items-center justify-center rounded-full bg-primary text-subhead font-semibold text-primary-foreground">{i + 1}</span>
              <h3 className="mt-4 text-headline">{title}</h3>
              <p className="mt-1 text-callout text-secondary-foreground">{text}</p>
            </li>
          ))}
        </ol>
        {signupOpen && (
          <div className="mt-12 text-center">
            <Button asChild size="xl">
              <Link href="/register?type=business">
                Empieza ahora <ArrowRight />
              </Link>
            </Button>
          </div>
        )}
      </section>
    </>
  );
}
