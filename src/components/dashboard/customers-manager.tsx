"use client";

import { useKeyedRequest } from "@/hooks/use-keyed-request";
import { useMemo, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronRight, Mail, Pencil, Phone, Plus, Search, UserCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { saveCustomer } from "@/actions/business";
import { FormAlert } from "@/components/auth/auth-card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import type { AppointmentStatus } from "@/lib/constants";
import { formatInZone, formatMoney } from "@/lib/format";
import { applyFieldErrors } from "@/lib/forms";
import type { BusinessCustomer } from "@/lib/queries/business";
import { createClient } from "@/lib/supabase/client";
import { cn, pluralize } from "@/lib/utils";
import { customerSchema, type CustomerInput } from "@/lib/validation/catalog";

type Sort = "recent" | "name" | "visits" | "value";

export function CustomersManager({
  businessId,
  timezone,
  currency,
  customers,
  canManage,
  initialId,
}: {
  businessId: string;
  timezone: string;
  currency: string;
  customers: BusinessCustomer[];
  canManage: boolean;
  initialId: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const [editing, setEditing] = useState<BusinessCustomer | "new" | null>(null);
  const PAGE = 50;
  const [limit, setLimit] = useState(PAGE);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = term
      ? customers.filter((c) => [c.full_name, c.email, c.phone].some((v) => v?.toLowerCase().includes(term)))
      : customers;
    const by: Record<Sort, (a: BusinessCustomer, b: BusinessCustomer) => number> = {
      recent: (a, b) => (b.last_visit ?? b.next_visit ?? b.created_at).localeCompare(a.last_visit ?? a.next_visit ?? a.created_at),
      name: (a, b) => a.full_name.localeCompare(b.full_name),
      visits: (a, b) => b.completed - a.completed,
      value: (a, b) => b.lifetime_cents - a.lifetime_cents,
    };
    return [...list].sort(by[sort]);
  }, [customers, q, sort]);

  const selected = customers.find((c) => c.id === selectedId) ?? null;
  const close = () => {
    setSelectedId(null);
    if (params.get("id")) router.replace(pathname, { scroll: false });
  };

  return (
    <>
      <PageHeader
        title="Clientes"
        description={`${pluralize(customers.length, "cliente")} · datos de contacto, historial de visitas y notas privadas.`}
        actions={canManage && <Button onClick={() => setEditing("new")}><Plus /> Añadir cliente</Button>}
      />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" placeholder="Busca por nombre, correo o teléfono" aria-label="Buscar clientes" className="pl-9" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} />
        </div>
        <NativeSelect aria-label="Ordenar" className="sm:w-52" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="recent">Actividad más reciente</option>
          <option value="name">Nombre (A–Z)</option>
          <option value="visits">Más visitas</option>
          <option value="value">Mayor gasto</option>
        </NativeSelect>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
          <EmptyState
            icon={Users}
            title={q ? "No hay clientes que coincidan" : "Aún no hay clientes"}
            description={q ? "Prueba con otro nombre, correo o teléfono." : "Los clientes se añaden automáticamente al reservar, o puedes añadirlos tú."}
          />
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          <table className="w-full text-callout">
            <thead className="hidden bg-surface-sunken text-left text-footnote text-muted-foreground md:table-header-group">
              <tr>
                <th className="px-5 py-3 font-medium">Cliente</th>
                <th className="px-3 py-3 text-right font-medium">Visitas</th>
                <th className="px-3 py-3 font-medium">Última visita</th>
                <th className="hidden px-3 py-3 font-medium lg:table-cell">Próxima visita</th>
                <th className="px-5 py-3 text-right font-medium">Gasto</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, limit).map((c) => (
                <tr
                  key={c.id}
                  tabIndex={0}
                  onClick={() => setSelectedId(c.id)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSelectedId(c.id))}
                  className="cursor-pointer border-t border-border-subtle first:border-t-0 transition-colors hover:bg-fill/30 focus-visible:bg-fill/40 focus-visible:outline-none md:first:border-t"
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={c.full_name} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-medium">
                          <span className="truncate">{c.full_name}</span>
                          {c.user_id && <UserCheck className="size-3.5 shrink-0 text-primary" aria-label="Tiene cuenta en Tempo" />}
                        </div>
                        <div className="max-w-[240px] truncate text-footnote text-muted-foreground">{c.email ?? c.phone ?? "Sin datos de contacto"}</div>
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-3 py-3 text-right tabular md:table-cell">
                    {c.completed}
                    {c.no_shows > 0 && <span className="ml-1.5 text-footnote text-destructive">{c.no_shows} no-show</span>}
                  </td>
                  <td className="hidden px-3 py-3 whitespace-nowrap md:table-cell">{c.last_visit ? formatInZone(c.last_visit, timezone, "d MMM yyyy") : <span className="text-muted-foreground">—</span>}</td>
                  <td className="hidden px-3 py-3 whitespace-nowrap lg:table-cell">{c.next_visit ? formatInZone(c.next_visit, timezone, "EEE d MMM") : <span className="text-muted-foreground">—</span>}</td>
                  <td className="px-5 py-3 text-right tabular">
                    <span className="hidden md:inline">{formatMoney(c.lifetime_cents, currency)}</span>
                    <ChevronRight className="inline size-4 text-muted-foreground md:hidden" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > limit && (
            <div className="border-t border-border-subtle p-3 text-center">
              <Button variant="ghost" onClick={() => setLimit((l) => l + PAGE)}>Mostrar más ({filtered.length - limit} restantes)</Button>
            </div>
          )}
        </div>
      )}

      <CustomerSheet
        customer={selected}
        onClose={close}
        timezone={timezone}
        currency={currency}
        canManage={canManage}
        businessId={businessId}
        onEdit={() => selected && setEditing(selected)}
      />
      {editing && (
        <CustomerDialog
          key={editing === "new" ? "new" : editing.id}
          businessId={businessId}
          customer={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onCreated={(id) => setSelectedId(id)}
        />
      )}
    </>
  );
}

type History = { id: string; starts_at: string; status: AppointmentStatus; service_name: string; price_cents: number; currency: string; employee: { full_name: string } | null };

function CustomerSheet({
  customer,
  onClose,
  timezone,
  currency,
  canManage,
  businessId,
  onEdit,
}: {
  customer: BusinessCustomer | null;
  onClose: () => void;
  timezone: string;
  currency: string;
  canManage: boolean;
  businessId: string;
  onEdit: () => void;
}) {
  const [notes, setNotes] = useState(customer?.notes ?? "");
  // Reset the draft when another customer is opened or their saved notes change.
  const notesSource = `${customer?.id ?? ""}|${customer?.notes ?? ""}`;
  const [notesSourceSeen, setNotesSourceSeen] = useState(notesSource);
  if (notesSource !== notesSourceSeen) {
    setNotesSourceSeen(notesSource);
    setNotes(customer?.notes ?? "");
  }
  const [saving, start] = useTransition();
  const id = customer?.id;

  const historyRequest = useKeyedRequest(id ? id : null, async () => {
    const { data, error } = await createClient()
      .from("appointments")
      .select("id, starts_at, status, service_name, price_cents, currency, employee:employees(full_name)")
      .eq("customer_id", id!)
      .order("starts_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return (data ?? []) as unknown as History[];
  });
  const history = historyRequest.error ? [] : (historyRequest.data ?? null);

  const saveNotes = () =>
    start(async () => {
      if (!customer) return;
      const result = await saveCustomer(businessId, customer.id, {
        fullName: customer.full_name,
        email: customer.email ?? "",
        phone: customer.phone ?? "",
        notes,
      });
      if (result.ok) toast.success("Notas guardadas");
      else toast.error(result.error);
    });

  const c = customer;
  return (
    <Sheet open={!!c} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        {c && (
          <>
            <SheetHeader>
              <div className="flex items-center gap-3">
                <Avatar name={c.full_name} size="lg" />
                <div className="min-w-0">
                  <SheetTitle className="truncate">{c.full_name}</SheetTitle>
                  <SheetDescription>
                    Cliente desde {formatInZone(c.created_at, timezone, "MMMM 'de' yyyy")}
                    {c.user_id && " · Cuenta de Tempo"}
                  </SheetDescription>
                </div>
              </div>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto px-6 py-5">
              <div className="flex flex-wrap gap-2">
                {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-subhead hover:bg-fill-hover"><Phone className="size-3.5" /> {c.phone}</a>}
                {c.email && <a href={`mailto:${c.email}`} className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full bg-fill px-3 py-1.5 text-subhead hover:bg-fill-hover"><Mail className="size-3.5" /> {c.email}</a>}
                {canManage && <Button variant="ghost" size="sm" onClick={onEdit}><Pencil /> Editar</Button>}
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-2">
                {[
                  ["Visitas", String(c.completed)],
                  ["Ausencias", String(c.no_shows)],
                  ["Gasto", formatMoney(c.lifetime_cents, currency, { compact: true })],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-fill/50 px-3 py-2.5">
                    <dt className="text-footnote text-muted-foreground">{k}</dt>
                    <dd className="text-headline tabular">{v}</dd>
                  </div>
                ))}
              </dl>
              <Field label="Notas privadas" htmlFor="customer-notes" className="mt-6" description="Solo tu equipo puede ver estas notas.">
                <Textarea id="customer-notes" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} readOnly={!canManage} maxLength={4000} placeholder={canManage ? "Preferencias, alergias, cualquier cosa útil para la próxima vez…" : "Sin notas"} />
              </Field>
              {canManage && notes !== (c.notes ?? "") && (
                <div className="mt-2 flex justify-end">
                  <Button size="sm" onClick={saveNotes} loading={saving}>Guardar notas</Button>
                </div>
              )}
              <h3 className="mt-7 mb-3 text-subhead font-semibold">Historial de citas</h3>
              {history === null ? (
                <div className="grid gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
              ) : history.length === 0 ? (
                <p className="text-subhead text-muted-foreground">Aún no hay citas.</p>
              ) : (
                <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
                  {history.map((h) => (
                    <li key={h.id}>
                      <a href={`/dashboard/appointments?id=${h.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-fill/30">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-callout font-medium">{h.service_name}</div>
                          <div className="truncate text-footnote text-muted-foreground">
                            {formatInZone(h.starts_at, timezone, "d MMM yyyy · h:mm a")}
                            {h.employee && ` · ${h.employee.full_name}`}
                          </div>
                        </div>
                        <div className={cn("text-right")}>
                          <StatusBadge status={h.status} />
                        </div>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function CustomerDialog({
  businessId,
  customer,
  onClose,
  onCreated,
}: {
  businessId: string;
  customer: BusinessCustomer | null;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const form = useForm<CustomerInput>({
    resolver: zodResolver(customerSchema),
    defaultValues: { fullName: customer?.full_name ?? "", email: customer?.email ?? "", phone: customer?.phone ?? "", notes: customer?.notes ?? "" },
  });
  const { register, handleSubmit, formState } = form;
  const linked = !!customer?.user_id;
  const onSubmit = handleSubmit((v) =>
    start(async () => {
      setError(null);
      const result = await saveCustomer(businessId, customer?.id ?? null, v);
      if (result.ok) {
        toast.success(result.message);
        if (!customer && result.data) onCreated(result.data.id);
        onClose();
      } else {
        setError(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      }
    }),
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{customer ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          <DialogDescription>
            {linked ? "Este cliente reservó con una cuenta de Tempo; los cambios solo afectan a tus registros." : "Añade a alguien que reservó por teléfono o llegó sin cita."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <FormAlert message={error} />
          <Field label="Nombre completo" htmlFor="cust-name" error={formState.errors.fullName?.message}>
            <Input id="cust-name" {...register("fullName")} autoFocus />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Correo" htmlFor="cust-email" optional error={formState.errors.email?.message}>
              <Input id="cust-email" type="email" {...register("email")} />
            </Field>
            <Field label="Teléfono" htmlFor="cust-phone" optional error={formState.errors.phone?.message}>
              <Input id="cust-phone" type="tel" {...register("phone")} />
            </Field>
          </div>
          <Field label="Notas privadas" htmlFor="cust-notes" optional>
            <Textarea id="cust-notes" rows={3} {...register("notes")} />
          </Field>
          {linked && <Badge tone="primary" className="justify-self-start"><UserCheck className="size-3" /> Vinculado a una cuenta de Tempo</Badge>}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
            <Button type="submit" loading={pending}>{customer ? "Guardar" : "Añadir cliente"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
