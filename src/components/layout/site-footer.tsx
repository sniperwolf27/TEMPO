import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

export function SiteFooter() {
  return (
    <footer className="border-t border-border-subtle bg-surface-sunken">
      <div className="mx-auto grid grid-cols-1 max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr_1fr] lg:px-8">
        <div>
          <div className="flex items-center gap-2">
            <LogoMark className="size-6" />
            <span className="font-semibold">Tempo</span>
          </div>
          <p className="mt-3 max-w-xs text-subhead text-secondary-foreground">
            Citas para todo tipo de negocio: de barberías a clínicas dentales.
          </p>
          <ThemeToggle className="mt-5" />
        </div>
        <FooterCol
          title="Explorar"
          links={[
            ["/businesses", "Todos los negocios"],
            ["/businesses?category=beauty-salon", "Salones de belleza"],
            ["/businesses?category=dental", "Dentistas"],
            ["/businesses?category=fitness", "Entrenadores personales"],
          ]}
        />
        <FooterCol
          title="Para negocios"
          links={[
            ["/#funciones", "Por qué Tempo"],
            ["/register?type=business", "Registra tu negocio"],
            ["/dashboard", "Panel del negocio"],
          ]}
        />
        <FooterCol
          title="Cuenta"
          links={[
            ["/login", "Iniciar sesión"],
            ["/register", "Crear cuenta"],
            ["/account/appointments", "Mis citas"],
          ]}
        />
      </div>
      <div className="border-t border-border-subtle">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-5 text-footnote text-muted-foreground sm:px-6 lg:px-8">
          <span>© Tempo</span>
          <Link href="/terminos" className="hover:text-foreground">Términos de uso</Link>
          <Link href="/privacidad" className="hover:text-foreground">Privacidad</Link>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h3 className="text-footnote font-semibold text-foreground">{title}</h3>
      <ul className="mt-3 grid gap-2">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-subhead text-secondary-foreground hover:text-foreground">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
