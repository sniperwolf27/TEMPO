"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Plus, Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { createBusinessAppointment } from "@/actions/appointments";
import { saveCustomer } from "@/actions/business";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import type { Slot } from "@/lib/availability";
import { formatDuration, formatInZone, formatPrice, todayInZone } from "@/lib/format";
import { searchCustomers } from "@/actions/staff";
import { cn } from "@/lib/utils";
import type { TeamOption } from "./staff-reschedule-dialog";
import { StaffSlotPicker } from "./staff-slot-picker";
import { Switch } from "@/components/ui/switch";

export type ServiceOption = { id: string; name: string; duration_minutes: number; price_cents: number; is_active: boolean };
type CustomerOption = { id: string; full_name: string; email: string | null; phone: string | null };

/** Phone / walk-in booking made by staff for a new or existing customer. */
export function NewAppointmentDialog({
  businessId,
  timezone,
  currency,
  services,
  team,
  canCreateCustomers,
  defaultDate,
  defaultEmployeeId,
  defaultTime,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: {
  businessId: string;
  timezone: string;
  currency: string;
  services: ServiceOption[];
  team: TeamOption[];
  canCreateCustomers: boolean;
  defaultDate?: string;
  defaultEmployeeId?: string;
  /** Local HH:mm to preselect when the slot is available (calendar click). */
  defaultTime?: string;
  trigger?: (open: () => void) => React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = (value: boolean) => {
    if (onOpenChange) onOpenChange(value);
    else setUncontrolledOpen(value);
  };
  const today = todayInZone(timezone);
  const [customer, setCustomer] = useState<CustomerOption | null>(null);
  const [serviceId, setServiceId] = useState("");
  const [employeeId, setEmployeeId] = useState(defaultEmployeeId ?? "");
  const [date, setDate] = useState(defaultDate && defaultDate >= today ? defaultDate : today);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [notes, setNotes] = useState("");
  const [flexible, setFlexible] = useState(false);
  const [pending, start] = useTransition();

  const activeServices = services.filter((s) => s.is_active);
  const eligible = useMemo(
    () => team.filter((t) => t.is_active && (!serviceId || t.service_ids.includes(serviceId))),
    [team, serviceId],
  );

  const reset = () => {
    setCustomer(null);
    setServiceId("");
    setEmployeeId(defaultEmployeeId ?? "");
    setDate(defaultDate && defaultDate >= today ? defaultDate : today);
    setSlot(null);
    setNotes("");
    setFlexible(false);
  };

  const chosenEmployee = slot ? (employeeId || slot.employeeIds[0]) : null;

  const submit = () =>
    start(async () => {
      if (!customer || !serviceId || !slot || !chosenEmployee) return;
      const result = await createBusinessAppointment({
        businessId,
        customerId: customer.id,
        serviceId,
        employeeId: chosenEmployee,
        startsAt: slot.start,
        notes,
        flexible,
      });
      if (result.ok) {
        toast.success("Cita reservada", {
          description: `${customer.full_name} · ${formatInZone(slot.start, timezone, "EEE d MMM 'a las' h:mm a")}`,
        });
        setOpen(false);
        reset();
      } else toast.error(result.error);
    });

  return (
    <>
      {controlledOpen !== undefined ? null : trigger ? (
        trigger(() => setOpen(true))
      ) : (
        <Button onClick={() => setOpen(true)}>
          <Plus /> Nueva cita
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Nueva cita</DialogTitle>
            <DialogDescription>Book on behalf of a customer. Times shown in {timezone.replace(/_/g, " ")}.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="grid content-start gap-5">
              <CustomerPicker businessId={businessId} value={customer} onChange={setCustomer} canCreate={canCreateCustomers} />
              <Field label="Servicio" htmlFor="new-appt-service">
                <NativeSelect
                  id="new-appt-service"
                  value={serviceId}
                  onChange={(e) => {
                    setServiceId(e.target.value);
                    setSlot(null);
                    if (employeeId && !team.find((t) => t.id === employeeId)?.service_ids.includes(e.target.value)) setEmployeeId("");
                  }}
                >
                  <option value="">Elige un servicio…</option>
                  {activeServices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {formatDuration(s.duration_minutes)} · {formatPrice(s.price_cents, currency)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Miembro del equipo" htmlFor="new-appt-employee">
                <NativeSelect
                  id="new-appt-employee"
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    setSlot(null);
                  }}
                >
                  <option value="">Cualquiera disponible</option>
                  {eligible.map((t) => (
                    <option key={t.id} value={t.id}>{t.full_name}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Nota de la reserva" htmlFor="new-appt-notes" optional description="La verán tu equipo y el cliente en la cita.">
                <Textarea id="new-appt-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
              </Field>
              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
                <span>
                  <span className="block text-callout font-medium">Horario flexible</span>
                  <span className="block text-footnote text-muted-foreground">El cliente acepta que el negocio mueva la cita si hace falta.</span>
                </span>
                <Switch checked={flexible} onCheckedChange={setFlexible} aria-label="Horario flexible" />
              </label>
            </div>
            <StaffSlotPicker
              preferredTime={defaultTime}
              businessId={businessId}
              serviceId={serviceId || null}
              employeeId={employeeId || null}
              timezone={timezone}
              date={date}
              onDateChange={setDate}
              minDate={today}
              value={slot}
              onChange={setSlot}
            />
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={submit} loading={pending} disabled={!customer || !serviceId || !slot}>
              {slot ? `Reservar ${formatInZone(slot.start, timezone, "d MMM, h:mm a")}` : "Reservar cita"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function CustomerPicker({
  businessId,
  value,
  onChange,
  canCreate,
}: {
  businessId: string;
  value: CustomerOption | null;
  onChange: (c: CustomerOption | null) => void;
  canCreate: boolean;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<CustomerOption[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ fullName: "", email: "", phone: "" });
  const [saving, start] = useTransition();

  useEffect(() => {
    if (value || creating) return;
    let cancelled = false;
    const handle = setTimeout(() => {
      searchCustomers(businessId, q)
        .then((rows) => !cancelled && setResults(rows))
        .catch(() => !cancelled && setResults([]));
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [q, businessId, value, creating]);

  if (value) {
    return (
      <Field label="Cliente">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5">
          <Avatar name={value.full_name} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-callout font-medium">{value.full_name}</div>
            <div className="truncate text-footnote text-muted-foreground">{value.email ?? value.phone ?? "Sin datos de contacto"}</div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onChange(null)}>Cambiar</Button>
        </div>
      </Field>
    );
  }

  if (creating) {
    const create = () =>
      start(async () => {
        const result = await saveCustomer(businessId, null, { ...draft, notes: "" });
        if (result.ok && result.data) {
          onChange({ id: result.data.id, full_name: draft.fullName, email: draft.email || null, phone: draft.phone || null });
          setCreating(false);
        } else if (!result.ok) toast.error(result.fieldErrors ? Object.values(result.fieldErrors).flat()[0] ?? result.error : result.error);
      });
    return (
      <div className="grid gap-3 rounded-2xl border border-border-subtle bg-surface-sunken p-4">
        <div className="text-subhead font-semibold">Nuevo cliente</div>
        <Input placeholder="Nombre completo" aria-label="Nombre completo" value={draft.fullName} onChange={(e) => setDraft({ ...draft, fullName: e.target.value })} autoFocus />
        <Input type="email" placeholder="Correo (opcional)" aria-label="Correo" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
        <Input type="tel" placeholder="Teléfono (opcional)" aria-label="Teléfono" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setCreating(false)}>Atrás</Button>
          <Button size="sm" onClick={create} loading={saving} disabled={draft.fullName.trim().length < 1}>Añadir cliente</Button>
        </div>
      </div>
    );
  }

  return (
    <Field label="Cliente" htmlFor="customer-search">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input id="customer-search" className="pl-9" placeholder="Busca por nombre, correo o teléfono" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      </div>
      <ul className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-border-subtle" role="listbox" aria-label="Clientes">
        {results === null ? (
          <li className="px-3 py-2.5 text-subhead text-muted-foreground">Cargando…</li>
        ) : results.length === 0 ? (
          <li className="px-3 py-2.5 text-subhead text-muted-foreground">No hay clientes que coincidan.</li>
        ) : (
          results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => onChange(c)}
                className={cn("flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left hover:bg-fill/50 focus-visible:bg-fill/60 focus-visible:outline-none")}
              >
                <Avatar name={c.full_name} size="xs" />
                <span className="min-w-0 flex-1 truncate text-subhead font-medium">{c.full_name}</span>
                <span className="truncate text-footnote text-muted-foreground">{c.email ?? c.phone}</span>
              </button>
            </li>
          ))
        )}
      </ul>
      {canCreate && (
        <Button type="button" variant="link" size="sm" className="mt-1 px-0" onClick={() => setCreating(true)}>
          <UserPlus /> Añadir un cliente nuevo
        </Button>
      )}
    </Field>
  );
}
