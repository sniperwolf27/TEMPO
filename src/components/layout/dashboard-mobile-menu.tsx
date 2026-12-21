"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarNav, type Area } from "./sidebar-nav";

export function DashboardMobileMenu({ area, label, sidebarTop }: { area: Area; label: string; sidebarTop?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="-ml-2 lg:hidden" aria-label="Abrir navegación">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="overflow-y-auto p-4">
        <SheetTitle className="sr-only">Navegación: {label}</SheetTitle>
        <div className="px-2 pb-5"><Logo /></div>
        {sidebarTop && <div className="mb-4">{sidebarTop}</div>}
        <SidebarNav area={area} onNavigate={() => setOpen(false)} />
        <div className="mt-auto pt-6"><ThemeToggle className="w-full" /></div>
      </SheetContent>
    </Sheet>
  );
}
