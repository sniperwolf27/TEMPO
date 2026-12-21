"use client";

import { useTransition } from "react";
import Link from "next/link";
import { CalendarDays, LayoutDashboard, LogOut, Settings, Shield, User } from "lucide-react";
import { signOut } from "@/actions/auth";
import { Avatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type MenuUser = {
  fullName: string;
  email: string;
  avatarUrl: string | null;
  role: "customer" | "business_owner" | "admin";
  hasBusiness: boolean;
};

export function UserMenu({ user }: { user: MenuUser }) {
  const [signingOut, startSignOut] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="cursor-pointer rounded-full focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none"
        aria-label="Menú de la cuenta"
      >
        <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64">
        <DropdownMenuLabel className="flex items-center gap-3 py-2">
          <Avatar name={user.fullName} src={user.avatarUrl} size="md" />
          <span className="min-w-0">
            <span className="block truncate text-callout font-semibold text-foreground">{user.fullName}</span>
            <span className="block truncate">{user.email}</span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {user.role === "admin" && (
          <DropdownMenuItem asChild>
            <Link href="/admin"><Shield /> Administración</Link>
          </DropdownMenuItem>
        )}
        {(user.hasBusiness || user.role === "business_owner") && (
          <DropdownMenuItem asChild>
            <Link href="/dashboard"><LayoutDashboard /> Panel del negocio</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <Link href="/account/appointments"><CalendarDays /> Mis citas</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/account/profile"><User /> Perfil</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/account/settings"><Settings /> Ajustes</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* Call the action directly: the menu unmounts on select, so a <form> inside it never submits. */}
        <DropdownMenuItem destructive disabled={signingOut} onSelect={() => startSignOut(() => signOut())}>
          <LogOut /> {signingOut ? "Cerrando sesión…" : "Cerrar sesión"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
