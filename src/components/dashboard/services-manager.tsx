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
import { formatDuration, formatPrice } from "@/lib/format";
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
    const key = s.category || "Services";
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
      if (result.ok) toast.success(s.is_active ? `${s.name} hidden from booking` : `${s.name} is bookable`);
      else toast.error(result.error);
    });

  return (
    <>
      <PageHeader
        title="Services"
        description="What customers can book, how long it takes and what it costs."
        actions={
          canManage && (
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add service
            </Button>
          )
        }
      />
      {services.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
          <EmptyState
            icon={Scissors}
            title="No services yet"
            description="Services are what customers book. Add your first one with its price and duration."
            action={canManage && <Button onClick={() => setEditing("new")}><Plus /> Add service</Button>}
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
                          {!s.is_active && <Badge tone="neutral">Hidden</Badge>}
                          {s.is_active && assigned.length === 0 && <Badge tone="warning">No one assigned</Badge>}
                        </div>
                        {s.description && <p className="mt-0.5 line-clamp-1 text-subhead text-muted-foreground">{s.description}</p>}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-footnote text-secondary-foreground">
                          <span className="inline-flex items-center gap-1"><Clock className="size-3.5" /> {formatDuration(s.duration_minutes)}</span>
                          {s.buffer_minutes > 0 && <span className="inline-flex items-center gap-1"><Timer className="size-3.5" /> {s.buffer_minutes} min buffer</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="flex -space-x-1.5" aria-label={`Offered by ${assigned.map((a) => a.full_name).join(", ") || "nobody"}`}>
                          {assigned.slice(0, 4).map((e) => (
                            <Avatar key={e.id} name={e.full_name} src={e.avatar_url} color={e.color} size="xs" className="ring-2 ring-surface" />
                          ))}
                          {assigned.length > 4 && <span className="inline-flex size-6 items-center justify-center rounded-full bg-fill text-[10px] font-semibold ring-2 ring-surface">+{assigned.length - 4}</span>}
                        </div>
                        <div className="w-20 text-right text-callout font-semibold tabular">{formatPrice(s.price_cents, currency)}</div>
                        {canManage && (
                          <>
                            <Switch checked={s.is_active} onCheckedChange={() => toggleActive(s)} aria-label={`${s.name} bookable`} />
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${s.name}`}><MoreHorizontal /></Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => setEditing(s)}><Pencil /> Edit</DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem destructive onSelect={() => setDeleting(s)}><Trash2 /> Delete</DropdownMenuItem>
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
          categories={[...groups.keys()].filter((c) => c !== "Services")}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="If this service has past bookings it will be hidden instead, so your history stays intact."
        confirmLabel="Delete service"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const result = await deleteService(businessId, deleting.id);
          if (result.ok) toast.success(result.message ?? "Service deleted");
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
          <DialogTitle>{service ? "Edit service" : "New service"}</DialogTitle>
          <DialogDescription>Customers see the name, description, duration and price when booking.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <FormAlert message={error} />
          <Field label="Name" htmlFor="svc-name" error={formState.errors.name?.message}>
            <Input id="svc-name" {...register("name")} autoFocus />
          </Field>
          <Field label="Description" htmlFor="svc-desc" optional error={formState.errors.description?.message}>
            <Textarea id="svc-desc" rows={3} {...register("description")} />
          </Field>
          <Field label="Category" htmlFor="svc-cat" optional description="Groups services on your booking page.">
            <Input id="svc-cat" list="svc-categories" {...register("category")} />
            <datalist id="svc-categories">
              {categories.map((c) => <option key={c} value={c} />)}
            </datalist>
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label={`Price (${currency})`} htmlFor="svc-price" error={formState.errors.price?.message}>
              <Input id="svc-price" type="number" inputMode="decimal" min={0} step="0.01" {...register("price", { valueAsNumber: true })} />
            </Field>
            <Field label="Duration (min)" htmlFor="svc-duration" error={formState.errors.durationMinutes?.message}>
              <Input id="svc-duration" type="number" inputMode="numeric" min={5} step={5} {...register("durationMinutes", { valueAsNumber: true })} />
            </Field>
            <Field label="Buffer (min)" htmlFor="svc-buffer" error={formState.errors.bufferMinutes?.message}>
              <Input id="svc-buffer" type="number" inputMode="numeric" min={0} step={5} {...register("bufferMinutes", { valueAsNumber: true })} />
            </Field>
          </div>
          <p className="-mt-3 text-footnote text-muted-foreground">Buffer is blocked after each appointment for clean-up or travel; customers don’t see it.</p>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-subhead font-medium">Who offers this service</legend>
            {team.length === 0 ? (
              <p className="text-subhead text-muted-foreground">Add team members first, then assign them here.</p>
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
                      {!t.is_active && <Badge tone="neutral">Inactive</Badge>}
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
          <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
            <span>
              <span className="block text-callout font-medium">Available for online booking</span>
              <span className="block text-footnote text-muted-foreground">Turn off to hide it without deleting.</span>
            </span>
            <Switch checked={isActive} onCheckedChange={(v) => setValue("isActive", v, { shouldDirty: true })} />
          </label>
          <DialogFooter className="mt-1">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={pending}>{service ? "Save changes" : "Create service"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
