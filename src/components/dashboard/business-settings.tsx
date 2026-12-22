"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { saveBookingSettings, saveOpeningHours } from "@/actions/business";
import { FormAlert } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SLOT_INTERVALS, WEEKDAY_ORDER, WEEKDAYS } from "@/lib/constants";
import { applyFieldErrors } from "@/lib/forms";
import type { ScheduleException } from "@/lib/queries/business";
import type { Tables } from "@/lib/database.types";
import {
  bookingSettingsSchema,
  openingHoursSchema,
  type BookingSettingsInput,
  type OpeningHoursInput,
} from "@/lib/validation/business";
import { ExceptionList } from "./team-manager";
import { TimeOffForm } from "./time-off-form";
import { TimeSelect } from "@/components/ui/time-select";

const hm = (t: string) => t.slice(0, 5);

export function OpeningHoursForm({ businessId, hours, canManage, timezone }: { businessId: string; hours: { weekday: number; opens_at: string; closes_at: string }[]; canManage: boolean; timezone?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const form = useForm<OpeningHoursInput>({
    resolver: zodResolver(openingHoursSchema),
    defaultValues: {
      days: [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
        const h = hours.find((x) => x.weekday === weekday);
        return { weekday, open: !!h, opensAt: h ? hm(h.opens_at) : "09:00", closesAt: h ? hm(h.closes_at) : "17:00" };
      }),
    },
  });
  const { register, handleSubmit, watch, setValue, formState } = form;
  const days = watch("days");

  const onSubmit = handleSubmit((v) =>
    start(async () => {
      setError(null);
      const result = await saveOpeningHours(businessId, v);
      if (result.ok) {
        toast.success(result.message);
        form.reset(v);
      } else {
        setError(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      }
    }),
  );

  return (
    <Card>
      <form onSubmit={onSubmit} noValidate>
        <CardHeader>
          <div>
            <CardTitle>Horario de apertura</CardTitle>
            <CardDescription>Los clientes solo pueden reservar dentro de este horario y cuando algún miembro del equipo trabaja.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <FormAlert message={error} />
          <fieldset disabled={!canManage} className="divide-y divide-border-subtle">
            {WEEKDAY_ORDER.map((weekday) => {
              const d = days[weekday];
              const err = formState.errors.days?.[weekday]?.closesAt?.message;
              return (
                <div key={weekday} className="py-2.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex w-36 items-center gap-3 text-callout font-medium">
                      <Switch checked={d.open} onCheckedChange={(v) => setValue(`days.${weekday}.open`, v, { shouldDirty: true })} aria-label={`Abierto el ${WEEKDAYS[weekday].toLowerCase()}`} />
                      {WEEKDAYS[weekday]}
                    </label>
                    {d.open ? (
                      <div className="flex items-center gap-1.5">
                        <TimeSelect timezone={timezone} className="h-9 w-[7.75rem]" aria-label={`${WEEKDAYS[weekday]}: apertura`} {...register(`days.${weekday}.opensAt`)} />
                        <span className="text-muted-foreground">–</span>
                        <TimeSelect timezone={timezone} className="h-9 w-[7.75rem]" aria-label={`${WEEKDAYS[weekday]}: cierre`} {...register(`days.${weekday}.closesAt`)} />
                      </div>
                    ) : (
                      <span className="text-subhead text-muted-foreground">Cerrado</span>
                    )}
                  </div>
                  {err && <p role="alert" className="mt-1 text-footnote text-destructive">{err}</p>}
                </div>
              );
            })}
          </fieldset>
        </CardContent>
        {canManage && (
          <CardFooter>
            <Button type="submit" loading={pending} disabled={!formState.isDirty}>Guardar horario</Button>
          </CardFooter>
        )}
      </form>
    </Card>
  );
}

export function ClosuresCard({ businessId, timezone, today, exceptions, canManage }: { businessId: string; timezone: string; today: string; exceptions: ScheduleException[]; canManage: boolean }) {
  const [adding, setAdding] = useState(false);
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Festivos y cierres</CardTitle>
          <CardDescription>Días u horas en que todo el negocio está cerrado. Las ausencias del equipo se gestionan en la página Equipo.</CardDescription>
        </div>
        {canManage && !adding && <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>Añadir cierre</Button>}
      </CardHeader>
      <CardContent className="grid gap-5">
        <ExceptionList businessId={businessId} timezone={timezone} items={exceptions} />
        {adding && (
          <div className="rounded-2xl border border-border-subtle bg-surface-sunken p-4">
            <TimeOffForm businessId={businessId} today={today} timezone={timezone} kinds={["holiday", "blocked"]} onDone={() => setAdding(false)} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function BookingPoliciesForm({ businessId, settings, canManage }: { businessId: string; settings: Tables<"business_settings">; canManage: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const form = useForm<BookingSettingsInput>({
    resolver: zodResolver(bookingSettingsSchema),
    defaultValues: {
      slotIntervalMinutes: settings.slot_interval_minutes,
      minNoticeMinutes: settings.min_notice_minutes,
      maxAdvanceDays: settings.max_advance_days,
      cancellationWindowHours: settings.cancellation_window_hours,
      rescheduleWindowHours: settings.reschedule_window_hours,
      autoConfirm: settings.auto_confirm,
      allowAnyProfessional: settings.allow_any_professional,
      allowGuestBooking: settings.allow_guest_booking,
      reminderHours: settings.reminder_hours,
      emailNewBookings: settings.email_new_bookings,
      bookingPolicyText: settings.booking_policy_text,
    },
  });
  const { register, handleSubmit, watch, setValue, formState } = form;
  const v = watch();
  const num = { valueAsNumber: true } as const;

  const onSubmit = handleSubmit((values) =>
    start(async () => {
      setError(null);
      const result = await saveBookingSettings(businessId, values);
      if (result.ok) {
        toast.success(result.message);
        form.reset(values);
      } else {
        setError(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      }
    }),
  );

  return (
    <Card>
      <form onSubmit={onSubmit} noValidate>
        <CardHeader>
          <div>
            <CardTitle>Políticas de reserva</CardTitle>
            <CardDescription>Reglas que el sistema de reservas aplica a los clientes. Tu equipo siempre puede reservar y mover citas.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <FormAlert message={error} />
          <fieldset disabled={!canManage} className="grid gap-5">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <Field label="Intervalo de horarios" htmlFor="bs-interval" description="Cada cuánto se ofrecen horas de inicio.">
                <NativeSelect id="bs-interval" value={v.slotIntervalMinutes} onChange={(e) => setValue("slotIntervalMinutes", Number(e.target.value), { shouldDirty: true })}>
                  {SLOT_INTERVALS.map((i) => <option key={i} value={i}>Cada {i} min</option>)}
                </NativeSelect>
              </Field>
              <Field label="Antelación mínima (min)" htmlFor="bs-notice" error={formState.errors.minNoticeMinutes?.message} description="p. ej. 120 = con 2 horas de antelación.">
                <Input id="bs-notice" type="number" min={0} step={15} {...register("minNoticeMinutes", num)} />
              </Field>
              <Field label="Reservar hasta (días)" htmlFor="bs-advance" error={formState.errors.maxAdvanceDays?.message} description="Con cuánta antelación pueden reservar los clientes.">
                <Input id="bs-advance" type="number" min={1} max={365} {...register("maxAdvanceDays", num)} />
              </Field>
              <Field label="Cancelar hasta (horas antes)" htmlFor="bs-cancel" error={formState.errors.cancellationWindowHours?.message} description="0 = en cualquier momento antes del inicio.">
                <Input id="bs-cancel" type="number" min={0} {...register("cancellationWindowHours", num)} />
              </Field>
              <Field label="Cambiar hasta (horas antes)" htmlFor="bs-resched" error={formState.errors.rescheduleWindowHours?.message}>
                <Input id="bs-resched" type="number" min={0} {...register("rescheduleWindowHours", num)} />
              </Field>
              <Field label="Recordatorio (horas antes)" htmlFor="bs-reminder" error={formState.errors.reminderHours?.message} description="Correo al cliente antes de su cita. 0 = sin recordatorio.">
                <Input id="bs-reminder" type="number" min={0} max={168} {...register("reminderHours", num)} />
              </Field>
            </div>
            <div className="grid gap-2">
              <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
                <span>
                  <span className="block text-callout font-medium">Confirmar reservas automáticamente</span>
                  <span className="block text-footnote text-muted-foreground">Desactivado: las nuevas reservas en línea quedan “pendientes” hasta que las confirmes.</span>
                </span>
                <Switch checked={v.autoConfirm} onCheckedChange={(x) => setValue("autoConfirm", x, { shouldDirty: true })} />
              </label>
              <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
                <span>
                  <span className="block text-callout font-medium">Permitir “cualquier profesional disponible”</span>
                  <span className="block text-footnote text-muted-foreground">Los clientes pueden no elegir; Tempo asigna al miembro del equipo con menos carga.</span>
                </span>
                <Switch checked={v.allowAnyProfessional} onCheckedChange={(x) => setValue("allowAnyProfessional", x, { shouldDirty: true })} />
              </label>
              <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
                <span>
                  <span className="block text-callout font-medium">Permitir reservas sin cuenta</span>
                  <span className="block text-footnote text-muted-foreground">Los clientes reservan solo con nombre y teléfono, y gestionan su cita con un enlace privado.</span>
                </span>
                <Switch checked={v.allowGuestBooking} onCheckedChange={(x) => setValue("allowGuestBooking", x, { shouldDirty: true })} />
              </label>
              <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
                <span>
                  <span className="block text-callout font-medium">Avisarme por correo de cada reserva</span>
                  <span className="block text-footnote text-muted-foreground">El dueño y los gerentes reciben un correo con cada reserva nueva. Las cancelaciones y cambios se avisan siempre.</span>
                </span>
                <Switch checked={v.emailNewBookings} onCheckedChange={(x) => setValue("emailNewBookings", x, { shouldDirty: true })} />
              </label>
            </div>
            <Field label="Política visible para los clientes" htmlFor="bs-policy" optional description="Se muestra en tu página de reservas y antes de confirmar.">
              <Textarea id="bs-policy" rows={4} {...register("bookingPolicyText")} />
            </Field>
          </fieldset>
        </CardContent>
        {canManage && (
          <CardFooter>
            <Button type="submit" loading={pending} disabled={!formState.isDirty}>Guardar políticas</Button>
          </CardFooter>
        )}
      </form>
    </Card>
  );
}
