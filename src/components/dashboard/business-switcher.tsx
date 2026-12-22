"use client";

import { BUSINESS_STATUS, type BusinessStatus } from "@/lib/constants";
import Link from "next/link";
import { useTransition } from "react";
import { Check, ChevronsUpDown, ExternalLink, Plus } from "lucide-react";
import { switchBusiness } from "@/actions/business";
import { BusinessLogo } from "@/components/business/business-cover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";

const ROLE_LABEL: Record<string, string> = { owner: "Dueño", manager: "Encargado", staff: "Personal" };

type Item = { id: string; name: string; slug: string; logo_url: string | null; status: string; role: string };

export function BusinessSwitcher({ current, items }: { current: Item; items: Item[] }) {
  const [pending, start] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border-subtle bg-surface px-2.5 py-2 text-left shadow-card transition-colors hover:bg-fill/40 focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none"
        aria-busy={pending}
      >
        <BusinessLogo name={current.name} src={current.logo_url} size="sm" className="size-8 rounded-lg text-caption" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-callout font-semibold">{current.name}</span>
          <span className="block text-footnote text-muted-foreground">{ROLE_LABEL[current.role] ?? current.role}</span>
        </span>
        <ChevronsUpDown className="size-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Tus negocios</DropdownMenuLabel>
        {items.map((b) => (
          <DropdownMenuItem key={b.id} onSelect={() => b.id !== current.id && start(async () => { await switchBusiness(b.id); })}>
            <BusinessLogo name={b.name} src={b.logo_url} size="sm" className="size-6 rounded-md text-[9px]" />
            <span className="flex-1 truncate">{b.name}</span>
            {b.status !== "active" && <Badge tone="warning" className="px-1.5 text-caption">{BUSINESS_STATUS[b.status as BusinessStatus]?.label ?? b.status}</Badge>}
            {b.id === current.id && <Check className="!text-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/b/${current.slug}`} target="_blank"><ExternalLink /> Ver página pública</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/onboarding"><Plus /> Añadir otro negocio</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
