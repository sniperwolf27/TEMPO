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
            Appointments for every kind of business — from barbershops to dental clinics.
          </p>
          <ThemeToggle className="mt-5" />
        </div>
        <FooterCol
          title="Discover"
          links={[
            ["/businesses", "All businesses"],
            ["/businesses?category=beauty-salon", "Beauty salons"],
            ["/businesses?category=dental", "Dentists"],
            ["/businesses?category=fitness", "Personal trainers"],
          ]}
        />
        <FooterCol
          title="For businesses"
          links={[
            ["/for-business", "Why Tempo"],
            ["/register?type=business", "List your business"],
            ["/dashboard", "Business dashboard"],
          ]}
        />
        <FooterCol
          title="Account"
          links={[
            ["/login", "Sign in"],
            ["/register", "Create account"],
            ["/account/appointments", "My appointments"],
          ]}
        />
      </div>
      <div className="border-t border-border-subtle">
        <div className="mx-auto max-w-7xl px-4 py-5 text-footnote text-muted-foreground sm:px-6 lg:px-8">
          Tempo is a demonstration booking platform.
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
