"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, MoreHorizontal } from "lucide-react";
import { BusinessLogo } from "@/components/business/business-cover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { BUSINESS_STATUS, type BusinessStatus } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { BusinessStatusDialog } from "./business-status-dialog";

export type AdminBusiness = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  city: string;
  country: string;
  email: string | null;
  phone: string | null;
  status: BusinessStatus;
  status_reason: string | null;
  created_at: string;
  timezone: string;
  category: { name: string } | null;
  owner: { id: string; full_name: string; email: string } | null;
  services: number;
  employees: number;
  upcoming: number;
};

const ACTIONS: Record<BusinessStatus, BusinessStatus[]> = {
  pending: ["active", "deactivated"],
  active: ["suspended", "deactivated"],
  suspended: ["active", "deactivated"],
  deactivated: ["active"],
};
const LABEL: Record<BusinessStatus, string> = { active: "Activar", pending: "Enviar a revisión", suspended: "Suspender", deactivated: "Desactivar" };

export function BusinessesTable({ rows, focusId }: { rows: AdminBusiness[]; focusId: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [change, setChange] = useState<{ business: AdminBusiness; status: BusinessStatus } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(focusId);
  const detail = rows.find((r) => r.id === detailId) ?? null;
  const date = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { month: "short", day: "numeric", year: "numeric" });

  const closeDetail = () => {
    setDetailId(null);
    if (params.get("id")) {
      const next = new URLSearchParams(params.toString());
      next.delete("id");
      router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
    }
  };

  const menu = (b: AdminBusiness) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Acciones para ${b.name}`} onClick={(e) => e.stopPropagation()}><MoreHorizontal /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {ACTIONS[b.status].map((s) => (
          <DropdownMenuItem key={s} destructive={s === "suspended" || s === "deactivated"} onSelect={() => setChange({ business: b, status: s })}>
            {LABEL[s]}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/b/${b.slug}`} target="_blank"><ExternalLink /> Ver página pública</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
        <table className="w-full text-callout">
          <thead className="hidden bg-surface-sunken text-left text-footnote text-muted-foreground md:table-header-group">
            <tr>
              <th className="px-5 py-3 font-medium">Negocio</th>
              <th className="px-3 py-3 font-medium">Dueño</th>
              <th className="hidden px-3 py-3 text-right font-medium lg:table-cell">Próximas</th>
              <th className="hidden px-3 py-3 font-medium lg:table-cell">Alta</th>
              <th className="hidden px-3 py-3 font-medium sm:table-cell">Estado</th>
              <th className="w-12 px-3 py-3"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr
                key={b.id}
                tabIndex={0}
                onClick={() => setDetailId(b.id)}
                onKeyDown={(e) => e.key === "Enter" && setDetailId(b.id)}
                className="cursor-pointer border-t border-border-subtle first:border-t-0 transition-colors hover:bg-fill/30 focus-visible:bg-fill/40 focus-visible:outline-none md:first:border-t"
              >
                <td className="w-full max-w-0 px-5 py-3 md:w-auto md:max-w-none">
                  <div className="flex items-center gap-3">
                    <BusinessLogo name={b.name} src={b.logo_url} size="sm" className="size-9 rounded-xl" />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{b.name}</div>
                      <div className="truncate text-footnote text-muted-foreground">{b.category?.name ?? "Sin categoría"}{b.city ? ` · ${b.city}` : ""}</div>
                      <div className="mt-1.5 sm:hidden"><Badge tone={BUSINESS_STATUS[b.status].tone} dot>{BUSINESS_STATUS[b.status].label}</Badge></div>
                    </div>
                  </div>
                </td>
                <td className="hidden px-3 py-3 md:table-cell">
                  <div className="truncate">{b.owner?.full_name}</div>
                  <div className="max-w-[220px] truncate text-footnote text-muted-foreground">{b.owner?.email}</div>
                </td>
                <td className="hidden px-3 py-3 text-right tabular lg:table-cell">{b.upcoming}</td>
                <td className="hidden px-3 py-3 whitespace-nowrap lg:table-cell">{date(b.created_at)}</td>
                <td className="hidden px-3 py-3 sm:table-cell"><Badge tone={BUSINESS_STATUS[b.status].tone} dot>{BUSINESS_STATUS[b.status].label}</Badge></td>
                <td className="px-3 py-3 text-right">{menu(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Sheet open={!!detail} onOpenChange={(o) => !o && closeDetail()}>
        <SheetContent>
          {detail && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-3">
                  <BusinessLogo name={detail.name} src={detail.logo_url} size="sm" className="size-12 rounded-2xl" />
                  <div className="min-w-0">
                    <SheetTitle className="truncate">{detail.name}</SheetTitle>
                    <SheetDescription>/b/{detail.slug}</SheetDescription>
                  </div>
                </div>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto px-6 py-5">
                <Badge tone={BUSINESS_STATUS[detail.status].tone} dot>{BUSINESS_STATUS[detail.status].label}</Badge>
                {detail.status_reason && <p className="mt-2 rounded-xl bg-fill/50 px-3 py-2 text-subhead">Motivo: {detail.status_reason}</p>}
                <dl className="mt-5 grid grid-cols-3 gap-2">
                  {[["Servicios", detail.services], ["Equipo", detail.employees], ["Próximas", detail.upcoming]].map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-fill/50 px-3 py-2.5">
                      <dt className="text-footnote text-muted-foreground">{k}</dt>
                      <dd className="text-headline tabular">{v}</dd>
                    </div>
                  ))}
                </dl>
                <dl className="mt-5 grid gap-3 text-callout">
                  {[
                    ["Dueño", `${detail.owner?.full_name ?? "—"} · ${detail.owner?.email ?? ""}`],
                    ["Categoría", detail.category?.name ?? "Sin categoría"],
                    ["Ubicación", [detail.city, detail.country].filter(Boolean).join(", ") || "—"],
                    ["Contacto", [detail.email, detail.phone].filter(Boolean).join(" · ") || "—"],
                    ["Zona horaria", detail.timezone],
                    ["Alta", date(detail.created_at)],
                  ].map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[96px_1fr] gap-3">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd className="min-w-0 break-words">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-6 flex flex-wrap gap-2">
                  {ACTIONS[detail.status].map((s) => (
                    <Button
                      key={s}
                      variant={s === "active" ? "primary" : "destructive-ghost"}
                      className={cn(s !== "active" && "border border-border-subtle")}
                      onClick={() => setChange({ business: detail, status: s })}
                    >
                      {LABEL[s]}
                    </Button>
                  ))}
                  <Link href={`/b/${detail.slug}`} target="_blank" className="inline-flex items-center gap-1 px-3 text-subhead text-primary hover:underline">
                    Página pública <ExternalLink className="size-3.5" />
                  </Link>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      <BusinessStatusDialog business={change?.business ?? null} status={change?.status ?? null} onOpenChange={(o) => !o && setChange(null)} />
    </>
  );
}
