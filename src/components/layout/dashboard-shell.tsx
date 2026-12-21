import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight } from "lucide-react";
import { Logo } from "@/components/logo";
import { HeaderAccount, HeaderAccountSkeleton } from "./header-account";
import { DashboardMobileMenu } from "./dashboard-mobile-menu";
import { MobileTabBar, SidebarNav, type Area } from "./sidebar-nav";

const AREA_LABEL: Record<Area, string> = { account: "My account", business: "Business", admin: "Platform admin" };

/**
 * Shared chrome for the three dashboards. The shell itself is static; only
 * session-dependent pieces stream in behind Suspense boundaries.
 */
export function DashboardShell({
  area,
  sidebarTop,
  children,
}: {
  area: Area;
  sidebarTop?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border-subtle bg-surface-sunken px-3 py-4 lg:flex">
        <div className="flex items-center justify-between px-2 pb-5">
          <Logo href="/" />
          <span className="rounded-full bg-fill px-2 py-0.5 text-caption font-medium text-secondary-foreground">{AREA_LABEL[area]}</span>
        </div>
        {sidebarTop && <div className="mb-4">{sidebarTop}</div>}
        <SidebarNav area={area} />
        <div className="mt-auto px-2 pt-4">
          <Link href="/businesses" className="inline-flex items-center gap-1 text-subhead text-secondary-foreground hover:text-foreground">
            Browse businesses <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="glass sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border-subtle px-4 sm:px-6 lg:px-8">
          <DashboardMobileMenu area={area} label={AREA_LABEL[area]} sidebarTop={sidebarTop} />
          <div className="lg:hidden">
            <Logo href="/" />
          </div>
          <div className="ml-auto">
            <Suspense fallback={<HeaderAccountSkeleton />}>
              <HeaderAccount compact />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">{children}</main>
      </div>
      <MobileTabBar area={area} />
    </div>
  );
}
