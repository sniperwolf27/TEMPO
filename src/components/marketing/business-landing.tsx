import Link from "next/link";
import {
  ArrowRight,
  Check,
  BellRing,
  CalendarSync,
  Shuffle,
  Smartphone,
  Star,
  UserRoundX,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { InstagramIcon, WhatsAppIcon } from "@/components/brand-icons";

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
    icon: InstagramIcon,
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

const SHOTS = [
  { src: "/landing/business.webp", title: "Tu página de reservas", text: "Con tus servicios, precios, fotos, opiniones y botón de WhatsApp." },
  { src: "/landing/times.webp", title: "Solo horas libres de verdad", text: "Tus clientes eligen y reservan en segundos, sin crear cuenta." },
  { src: "/landing/email.webp", title: "Confirmación y recordatorio", text: "Con tu nombre y tu color. Pueden cambiar o cancelar ellos mismos." },
  { src: "/landing/dashboard.webp", title: "Tu día, de un vistazo", text: "Quién viene ahora, a qué hora y un toque para llamar o escribir." },
];

const INCLUDED = [
  "Página de reservas con tu marca",
  "Reservas sin límite, 24/7",
  "Confirmaciones y recordatorios por correo",
  "Calendario para todo tu equipo",
  "Clientes, opiniones y estadísticas",
  "Sincronización con Google Calendar e iPhone",
];

export type LandingPlan = { price: string; period: string; note: string; whatsapp: string; email: string };

function PhoneShot({ src, alt, priority }: { src: string; alt: string; priority?: boolean }) {
  return (
    <div className="mx-auto w-full max-w-[260px] rounded-[2.4rem] bg-[#1d1d1f] p-2 shadow-popover ring-1 ring-black/10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={390}
        height={664}
        loading={priority ? undefined : "lazy"}
        className="aspect-[390/664] w-full rounded-[1.9rem] bg-surface object-cover object-top"
      />
    </div>
  );
}

/** Home page: what Tempo does for a business, in its owner's words. */
export function BusinessLanding({ signupOpen, requireApproval, plan }: { signupOpen: boolean; requireApproval: boolean; plan: LandingPlan }) {
  const waDigits = plan.whatsapp.replace(/\D/g, "");
  const contactHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent("Hola, me interesa Tempo para mi negocio.")}`
    : `mailto:${plan.email}?subject=${encodeURIComponent("Quiero Tempo para mi negocio")}`;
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
          <li className="flex items-center gap-1.5"><WhatsAppIcon className="size-4" style={{ color: "#25D366" }} /> Botón de WhatsApp</li>
          <li className="flex items-center gap-1.5"><CalendarSync className="size-4 text-primary" /> Google Calendar</li>
        </ul>
      </section>

      <section aria-label="Así se ve" className="pb-16">
        <div className="-mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-6 pb-4 sm:mx-auto sm:grid sm:max-w-6xl sm:grid-cols-2 sm:gap-8 sm:overflow-visible sm:px-6 lg:grid-cols-4">
          {SHOTS.map((shot, i) => (
            <figure key={shot.src} className="w-[72%] shrink-0 snap-center sm:w-auto">
              <PhoneShot src={shot.src} alt={shot.title} priority={i < 2} />
              <figcaption className="mt-4 text-center">
                <div className="text-headline">{shot.title}</div>
                <p className="mx-auto mt-1 max-w-[260px] text-subhead text-secondary-foreground">{shot.text}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section id="funciones" className="scroll-mt-20 border-y border-border-subtle bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="mx-auto max-w-2xl text-center text-title-1 text-balance">Lo que hace por ti mientras atiendes</h2>
          <div className="mt-10 grid grid-cols-1 gap-x-10 gap-y-7 sm:mt-12 sm:grid-cols-2 sm:gap-y-10 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex gap-4 sm:block">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-tint text-primary">
                  <f.icon className="size-5" strokeWidth={1.9} />
                </span>
                <div>
                  <h3 className="text-headline sm:mt-4 sm:text-title-3">{f.title}</h3>
                  <p className="mt-1 text-subhead text-secondary-foreground sm:mt-1.5 sm:text-callout">{f.text}</p>
                </div>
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
      <section id="precio" className="scroll-mt-20 border-t border-border-subtle bg-surface">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-20">
          <h2 className="text-center text-title-1">Un solo plan, todo incluido</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-callout text-secondary-foreground">
            Sin comisiones por reserva ni letra pequeña. Te ayudamos a dejarlo configurado.
          </p>
          <div className="mx-auto mt-10 max-w-md rounded-3xl bg-background p-8 shadow-popover ring-1 ring-border-subtle">
            {plan.price ? (
              <div className="text-center">
                <div className="text-[2.75rem] leading-none font-semibold tracking-tight">{plan.price}</div>
                <div className="mt-1 text-callout text-secondary-foreground">{plan.period}</div>
              </div>
            ) : (
              <div className="text-center">
                <div className="text-title-2">Precio según tu negocio</div>
                <div className="mt-1 text-callout text-secondary-foreground">Escríbenos y te lo decimos en el día.</div>
              </div>
            )}
            {plan.note && <p className="mt-4 rounded-full bg-primary-tint px-4 py-2 text-center text-subhead font-medium text-primary">{plan.note}</p>}
            <ul className="mt-6 grid gap-2.5">
              {INCLUDED.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-callout">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" strokeWidth={2.5} />
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-8 grid gap-2">
              {signupOpen && (
                <Button asChild size="xl">
                  <Link href="/register?type=business">
                    Crear mi página de reservas <ArrowRight />
                  </Link>
                </Button>
              )}
              <Button asChild size="xl" variant="secondary">
                <a href={contactHref} target="_blank" rel="noreferrer">
                  {waDigits ? <WhatsAppIcon className="size-5" style={{ color: "#25D366" }} /> : null}
                  {waDigits ? "Escríbenos por WhatsApp" : "Escríbenos"}
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
