"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Clock, MoreHorizontal, Pencil, Plus, Scissors, Timer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteService, saveService } from "@/actions/business";
import { FormAlert } from "@/components/auth/auth-card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { currencyDecimals, formatDuration, formatPrice } from "@/lib/format";
import { applyFieldErrors } from "@/lib/forms";
import type { StaffEmployee, StaffService } from "@/lib/queries/business";
import { cn } from "@/lib/utils";
import { serviceSchema, type ServiceInput } from "@/lib/validation/catalog";

export function ServicesManager({
  businessId,
  currency,
  services,
  team,
  canManage,
}: {
  businessId: string;
  currency: string;
  services: StaffService[];
  team: StaffEmployee[];
  canManage: boolean;
}) {
  const [editing, setEditing] = useState<StaffService | "new" | null>(null);
  const [deleting, setDeleting] = useState<StaffService | null>(null);
  const [, startToggle] = useTransition();
  const teamById = new Map(team.map((t) => [t.id, t]));

  const groups = new Map<string, StaffService[]>();
  for (const s of services) {
    const key = s.category || "Servicios";
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }

  const toggleActive = (s: StaffService) =>
    startToggle(async () => {
      const result = await saveService(businessId, s.id, {
        name: s.name,
        description: s.description,
        category: s.category,
        price: s.price_cents / 100,
        durationMinutes: s.duration_minutes,
        bufferMinutes: s.buffer_minutes,
        isActive: !s.is_active,
        employeeIds: s.employee_ids,
      });
      if (result.ok) toast.success(s.is_active ? `${s.name} ya no se puede reservar` : `${s.name} ya se puede reservar`);
      else toast.error(result.error);
    });

  return (
    <>
      <PageHeader
        title="Servicios"
        description="Lo que tus clientes pueden reservar, cuánto dura y cuánto cuesta."
        actions={
          canManage && (
            <Button onClick={() => setEditing("new")}>
              <Plus /> Añadir servicio
            </Button>
          )
        }
      />
      {services.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
          <EmptyState
            icon={Scissors}
            title="Aún no hay servicios"
            description="Los servicios son lo que reservan tus clientes. Añade el primero con su precio y duración."
            action={canManage && <Button onClick={() => setEditing("new")}><Plus /> Añadir servicio</Button>}
          />
        </div>
      ) : (
        <div className="grid gap-8">
          {[...groups.entries()].map(([category, list]) => (
            <section key={category}>
              <h2 className="mb-3 text-subhead font-semibold tracking-wide text-muted-foreground uppercase">{category}</h2>
              <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
                {list.map((s) => {
                  const assigned = s.employee_ids.map((id) => teamById.get(id)).filter(Boolean) as StaffEmployee[];
                  return (
                    <li key={s.id} className={cn("flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-5", !s.is_active && "bg-surface-sunken")}>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn("text-callout font-semibold", !s.is_active && "text-muted-foreground")}>{s.name}</span>
                          {!s.is_active && <Badge tone="neutral">Oculto</Badge>}
                          {s.is_active && assigned.length === 0 && <Badge tone="warning">Sin asignar</Badge>}
                        </div>
                        {s.description && <p className="mt-0.5 line-clamp-1 text-subhead text-muted-foreground">{s.description}</p>}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-footnote text-secondary-foreground">
                          <span className="inline-flex items-center gap-1"><Clock className="size-3.5" /> {formatDuration(s.duration_minutes)}</span>
                          {s.buffer_minutes > 0 && <span className="inline-flex items-center gap-1"><Timer className="size-3.5" /> {s.buffer_minutes} min de margen</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="flex -space-x-1.5" aria-label={`Lo ofrece: ${assigned.map((a) => a.full_name).join(", ") || "nadie"}`}>
                          {assigned.slice(0, 4).map((e) => (
                            <Avatar key={e.id} name={e.full_name} src={e.avatar_url} color={e.color} size="xs" className="ring-2 ring-surface" />
                          ))}
                          {assigned.length > 4 && <span className="inline-flex size-6 items-center justify-center rounded-full bg-fill text-[10px] font-semibold ring-2 ring-surface">+{assigned.length - 4}</span>}
                        </div>
                        <div className="min-w-20 text-right text-callout font-semibold whitespace-nowrap tabular">{formatPrice(s.price_cents, currency)}</div>
                        {canManage && (
                          <>
                            <Switch checked={s.is_active} onCheckedChange={() => toggleActive(s)} aria-label={`${s.name} reservable`} />
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon-sm" aria-label={`Acciones para ${s.name}`}><MoreHorizontal /></Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => setEditing(s)}><Pencil /> Editar</DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem destructive onSelect={() => setDeleting(s)}><Trash2 /> Eliminar</DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {editing && (
        <ServiceDialog
          key={editing === "new" ? "new" : editing.id}
          businessId={businessId}
          currency={currency}
          service={editing === "new" ? null : editing}
          team={team}
          categories={[...groups.keys()].filter((c) => c !== "Servicios")}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`¿Eliminar ${deleting?.name}?`}
        description="Si este servicio tiene reservas anteriores, se ocultará en su lugar para conservar tu historial."
        confirmLabel="Eliminar servicio"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const result = await deleteService(businessId, deleting.id);
          if (result.ok) toast.success(result.message ?? "Servicio eliminado");
          else {
            toast.error(result.error);
            return false;
          }
        }}
      />
    </>
  );
}

function ServiceDialog({
  businessId,
  currency,
  service,
  team,
  categories,
  onClose,
}: {
  businessId: string;
  currency: string;
  service: StaffService | null;
  team: StaffEmployee[];
  categories: string[];
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const form = useForm<ServiceInput>({
    resolver: zodResolver(serviceSchema),
    defaultValues: {
      name: service?.name ?? "",
      description: service?.description ?? "",
      category: service?.category ?? "",
      price: service ? service.price_cents / 100 : 0,
      durationMinutes: service?.duration_minutes ?? 30,
      bufferMinutes: service?.buffer_minutes ?? 0,
      isActive: service?.is_active ?? true,
      employeeIds: service?.employee_ids ?? team.filter((t) => t.is_active).map((t) => t.id),
    },
  });
  const { register, handleSubmit, formState, watch, setValue } = form;
  const selected = watch("employeeIds");
  const isActive = watch("isActive");

  const onSubmit = handleSubmit((values) =>
    start(async () => {
      setError(null);
      const result = await saveService(businessId, service?.id ?? null, values);
      if (result.ok) {
        toast.success(result.message);
        onClose();
      } else {
        setError(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      }
    }),
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{service ? "Editar servicio" : "Nuevo servicio"}</DialogTitle>
          <DialogDescription>Los clientes ven el nombre, la descripción, la duración y el precio al reservar.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <FormAlert message={error} />
          <Field label="Nombre" htmlFor="svc-name" error={formState.errors.name?.message}>
            <Input id="svc-name" {...register("name")} autoFocus />
          </Field>
          <Field label="Descripción" htmlFor="svc-desc" optional error={formState.errors.description?.message}>
            <Textarea id="svc-desc" rows={3} {...register("description")} />
          </Field>
          <Field label="Categoría" htmlFor="svc-cat" optional description="Agrupa los servicios en tu página de reservas.">
            <Input id="svc-cat" list="svc-categories" {...register("category")} />
            <datalist id="svc-categories">
              {categories.map((c) => <option key={c} value={c} />)}
            </datalist>
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label={`Precio (${currency})`} htmlFor="svc-price" error={formState.errors.price?.message}>
              <Input id="svc-price" type="number" inputMode="decimal" min={0} step={currencyDecimals(currency) === 0 ? 1 : 0.01} {...register("price", { valueAsNumber: true })} />
            </Field>
            <Field label="Duración (min)" htmlFor="svc-duration" error={formState.errors.durationMinutes?.message}>
              <Input id="svc-duration" type="number" inputMode="numeric" min={5} step={5} {...register("durationMinutes", { valueAsNumber: true })} />
            </Field>
            <Field label="Margen (min)" htmlFor="svc-buffer" error={formState.errors.bufferMinutes?.message}>
              <Input id="svc-buffer" type="number" inputMode="numeric" min={0} step={5} {...register("bufferMinutes", { valueAsNumber: true })} />
            </Field>
          </div>
          <p className="-mt-3 text-footnote text-muted-foreground">El margen se bloquea después de cada cita para limpieza o traslados; los clientes no lo ven.</p>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-subhead font-medium">Quién ofrece este servicio</legend>
            {team.length === 0 ? (
              <p className="text-subhead text-muted-foreground">Primero añade miembros al equipo y luego asígnalos aquí.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {team.map((t) => {
                  const checked = selected.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={cn(
                        "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors",
                        checked ? "border-primary bg-primary-tint/50" : "border-border-subtle hover:bg-fill/40",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--primary)]"
                        checked={checked}
                        onChange={(e) =>
                          setValue("employeeIds", e.target.checked ? [...selected, t.id] : selected.filter((id) => id !== t.id), { shouldDirty: true })
                        }
                      />
                      <Avatar name={t.full_name} src={t.avatar_url} color={t.color} size="xs" />
                      <span className="min-w-0 flex-1 truncate text-subhead">{t.full_name}</span>
                      {!t.is_active && <Badge tone="neutral">Inactivo</Badge>}
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
          <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
            <span>
              <span className="block text-callout font-medium">Disponible para reservas en línea</span>
              <span className="block text-footnote text-muted-foreground">Desactívalo para ocultarlo sin eliminarlo.</span>
            </span>
            <Switch checked={isActive} onCheckedChange={(v) => setValue("isActive", v, { shouldDirty: true })} />
          </label>
          <DialogFooter className="mt-1">
            <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
            <Button type="submit" loading={pending}>{service ? "Guardar cambios" : "Crear servicio"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
