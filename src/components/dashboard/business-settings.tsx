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
import type { Tables } from "@/lib/supabase/database.types";
import {
  bookingSettingsSchema,
  openingHoursSchema,
  type BookingSettingsInput,
  type OpeningHoursInput,
} from "@/lib/validation/business";
import { ExceptionList } from "./team-manager";
import { TimeOffForm } from "./time-off-form";

const hm = (t: string) => t.slice(0, 5);

export function OpeningHoursForm({ businessId, hours, canManage }: { businessId: string; hours: { weekday: number; opens_at: string; closes_at: string }[]; canManage: boolean }) {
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
            <CardTitle>Opening hours</CardTitle>
            <CardDescription>Customers can only book inside these hours, and only when a team member is working.</CardDescription>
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
                      <Switch checked={d.open} onCheckedChange={(v) => setValue(`days.${weekday}.open`, v, { shouldDirty: true })} aria-label={`Open on ${WEEKDAYS[weekday]}`} />
                      {WEEKDAYS[weekday]}
                    </label>
                    {d.open ? (
                      <div className="flex items-center gap-1.5">
                        <Input type="time" step={900} className="h-9 w-[8.75rem]" aria-label={`${WEEKDAYS[weekday]} opens`} {...register(`days.${weekday}.opensAt`)} />
                        <span className="text-muted-foreground">–</span>
                        <Input type="time" step={900} className="h-9 w-[8.75rem]" aria-label={`${WEEKDAYS[weekday]} closes`} {...register(`days.${weekday}.closesAt`)} />
                      </div>
                    ) : (
                      <span className="text-subhead text-muted-foreground">Closed</span>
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
            <Button type="submit" loading={pending} disabled={!formState.isDirty}>Save hours</Button>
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
          <CardTitle>Holidays & closures</CardTitle>
          <CardDescription>Days or hours when the whole business is closed. Team time off is managed on the Team page.</CardDescription>
        </div>
        {canManage && !adding && <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>Add closure</Button>}
      </CardHeader>
      <CardContent className="grid gap-5">
        <ExceptionList businessId={businessId} timezone={timezone} items={exceptions} />
        {adding && (
          <div className="rounded-2xl border border-border-subtle bg-surface-sunken p-4">
            <TimeOffForm businessId={businessId} today={today} kinds={["holiday", "blocked"]} onDone={() => setAdding(false)} />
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
            <CardTitle>Booking policies</CardTitle>
            <CardDescription>Rules enforced by the booking engine for customers. Your team can always book and move appointments.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <FormAlert message={error} />
          <fieldset disabled={!canManage} className="grid gap-5">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <Field label="Time slot interval" htmlFor="bs-interval" description="How often start times are offered.">
                <NativeSelect id="bs-interval" value={v.slotIntervalMinutes} onChange={(e) => setValue("slotIntervalMinutes", Number(e.target.value), { shouldDirty: true })}>
                  {SLOT_INTERVALS.map((i) => <option key={i} value={i}>Every {i} min</option>)}
                </NativeSelect>
              </Field>
              <Field label="Minimum notice (min)" htmlFor="bs-notice" error={formState.errors.minNoticeMinutes?.message} description="e.g. 120 = 2 hours ahead.">
                <Input id="bs-notice" type="number" min={0} step={15} {...register("minNoticeMinutes", num)} />
              </Field>
              <Field label="Book up to (days)" htmlFor="bs-advance" error={formState.errors.maxAdvanceDays?.message} description="How far ahead customers can book.">
                <Input id="bs-advance" type="number" min={1} max={365} {...register("maxAdvanceDays", num)} />
              </Field>
              <Field label="Cancel until (hours before)" htmlFor="bs-cancel" error={formState.errors.cancellationWindowHours?.message} description="0 = any time before start.">
                <Input id="bs-cancel" type="number" min={0} {...register("cancellationWindowHours", num)} />
              </Field>
              <Field label="Reschedule until (hours before)" htmlFor="bs-resched" error={formState.errors.rescheduleWindowHours?.message}>
                <Input id="bs-resched" type="number" min={0} {...register("rescheduleWindowHours", num)} />
              </Field>
            </div>
            <div className="grid gap-2">
              <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
                <span>
                  <span className="block text-callout font-medium">Confirm bookings automatically</span>
                  <span className="block text-footnote text-muted-foreground">Off: new online bookings wait as “pending” until you confirm them.</span>
                </span>
                <Switch checked={v.autoConfirm} onCheckedChange={(x) => setValue("autoConfirm", x, { shouldDirty: true })} />
              </label>
              <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
                <span>
                  <span className="block text-callout font-medium">Allow “any available professional”</span>
                  <span className="block text-footnote text-muted-foreground">Customers can skip choosing; Tempo assigns the least busy team member.</span>
                </span>
                <Switch checked={v.allowAnyProfessional} onCheckedChange={(x) => setValue("allowAnyProfessional", x, { shouldDirty: true })} />
              </label>
            </div>
            <Field label="Policy shown to customers" htmlFor="bs-policy" optional description="Shown on your booking page and before confirming.">
              <Textarea id="bs-policy" rows={4} {...register("bookingPolicyText")} />
            </Field>
          </fieldset>
        </CardContent>
        {canManage && (
          <CardFooter>
            <Button type="submit" loading={pending} disabled={!formState.isDirty}>Save policies</Button>
          </CardFooter>
        )}
      </form>
    </Card>
  );
}
