import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { HeaderAccount, HeaderAccountSkeleton } from "./header-account";
import { MobileNav } from "./mobile-nav";

const NAV = [
  { href: "/businesses", label: "Discover" },
  { href: "/businesses?category=barbershop", label: "Barbers" },
  { href: "/businesses?category=nails-spa", label: "Spas" },
  { href: "/businesses?category=medical", label: "Health" },
  { href: "/for-business", label: "For businesses" },
];

export function SiteHeader() {
  return (
    <header className="glass sticky top-0 z-40 border-b border-border-subtle">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
        <MobileNav items={NAV} />
        <Logo />
        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full px-3 py-1.5 text-subhead text-secondary-foreground transition-colors hover:text-foreground focus-ring"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto">
          <Suspense fallback={<HeaderAccountSkeleton />}>
            <HeaderAccount />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
