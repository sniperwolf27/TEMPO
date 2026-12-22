"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BarChart3, Building2, CalendarDays, CalendarRange, ClipboardList, History, LayoutGrid, ListChecks, Scissors, Settings, Shapes, Star, Store, type LucideIcon, User, Users, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

export type Area = "account" | "business" | "admin";

const NAV: Record<Area, { href: string; label: string; icon: LucideIcon; exact?: boolean }[]> = {
  account: [
    { href: "/account", label: "Resumen", icon: LayoutGrid, exact: true },
    { href: "/account/appointments", label: "Mis citas", icon: CalendarDays },
    { href: "/account/history", label: "Historial", icon: History },
    { href: "/account/profile", label: "Perfil", icon: User },
    { href: "/account/settings", label: "Ajustes", icon: Settings },
  ],
  business: [
    { href: "/dashboard", label: "Resumen", icon: LayoutGrid, exact: true },
    { href: "/dashboard/calendar", label: "Calendario", icon: CalendarRange },
    { href: "/dashboard/appointments", label: "Citas", icon: ClipboardList },
    { href: "/dashboard/services", label: "Servicios", icon: Scissors },
    { href: "/dashboard/employees", label: "Equipo", icon: UsersRound },
    { href: "/dashboard/customers", label: "Clientes", icon: Users },
    { href: "/dashboard/reviews", label: "Opiniones", icon: Star },
    { href: "/dashboard/analytics", label: "Estadísticas", icon: BarChart3 },
    { href: "/dashboard/profile", label: "Perfil del negocio", icon: Store },
    { href: "/dashboard/settings", label: "Ajustes", icon: Settings },
  ],
  admin: [
    { href: "/admin", label: "Resumen", icon: LayoutGrid, exact: true },
    { href: "/admin/businesses", label: "Negocios", icon: Building2 },
    { href: "/admin/users", label: "Usuarios", icon: Users },
    { href: "/admin/categories", label: "Categorías", icon: Shapes },
    { href: "/admin/reviews", label: "Opiniones", icon: Star },
    { href: "/admin/analytics", label: "Estadísticas", icon: BarChart3 },
    { href: "/admin/activity", label: "Actividad", icon: Activity },
    { href: "/admin/settings", label: "Configuración", icon: ListChecks },
  ],
};

export function SidebarNav({ area, onNavigate }: { area: Area; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Sección" className="grid gap-0.5">
      {NAV[area].map((item) => {
        const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-[10px] px-3 py-2 text-callout font-medium transition-colors focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none",
              active ? "bg-primary-tint text-primary" : "text-secondary-foreground hover:bg-fill hover:text-foreground",
            )}
          >
            <item.icon className="size-[18px]" strokeWidth={active ? 2.2 : 1.9} aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** What gets a tab on phones: the screens used every day (the rest are in the ☰ menu). */
const MOBILE_TABS: Partial<Record<Area, string[]>> = {
  business: ["/dashboard", "/dashboard/calendar", "/dashboard/appointments", "/dashboard/customers"],
  admin: ["/admin", "/admin/businesses", "/admin/users", "/admin/reviews"],
};

/** Compact bottom tab bar for phones. */
export function MobileTabBar({ area }: { area: Area }) {
  const pathname = usePathname();
  const tabs = MOBILE_TABS[area];
  const items = tabs ? tabs.map((href) => NAV[area].find((i) => i.href === href)!).filter(Boolean) : NAV[area].slice(0, 5);
  return (
    <nav aria-label="Navegación rápida" className="glass fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="flex">
        {items.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn("flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium", active ? "text-primary" : "text-muted-foreground")}
              >
                <item.icon className="size-[22px]" strokeWidth={active ? 2.2 : 1.8} aria-hidden />
                {item.label.replace("Mis citas", "Citas").replace("Perfil del negocio", "Perfil").replace("Estadísticas", "Datos")}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
