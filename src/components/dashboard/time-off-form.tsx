"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { createScheduleException } from "@/actions/business";
import { FormAlert } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { applyFieldErrors } from "@/lib/forms";
import { exceptionSchema, type ExceptionInput } from "@/lib/validation/business";

/** Create a holiday / time-off / blocked period for the business or one team member. */
export function TimeOffForm({
  businessId,
  employeeId,
  today,
  onDone,
  kinds = ["time_off", "blocked"],
}: {
  businessId: string;
  employeeId?: string;
  today: string;
  onDone?: () => void;
  kinds?: ExceptionInput["kind"][];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const form = useForm<ExceptionInput>({
    resolver: zodResolver(exceptionSchema),
    defaultValues: { employeeId: employeeId ?? "", kind: kinds[0], startDate: today, endDate: today, allDay: true, startTime: "09:00", endTime: "12:00", reason: "" },
  });
  const { register, handleSubmit, watch, setValue, formState, reset } = form;
  const allDay = watch("allDay");
  const startDate = watch("startDate");

  const onSubmit = handleSubmit((values) =>
    start(async () => {
      setError(null);
      const result = await createScheduleException(businessId, values);
      if (result.ok) {
        toast.success(values.kind === "holiday" ? "Closure added" : "Time off added", { description: "Online booking is blocked for that period." });
        reset({ ...values, reason: "" });
        onDone?.();
      } else {
        setError(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      }
    }),
  );

  const labels: Record<ExceptionInput["kind"], string> = { holiday: "Holiday / closed", time_off: "Time off", blocked: "Blocked time" };

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormAlert message={error} />
      {kinds.length > 1 && (
        <Field label="Type" htmlFor="ex-kind">
          <NativeSelect id="ex-kind" {...register("kind")}>
            {kinds.map((k) => <option key={k} value={k}>{labels[k]}</option>)}
          </NativeSelect>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="From" htmlFor="ex-start" error={formState.errors.startDate?.message}>
          <Input id="ex-start" type="date" min={today} {...register("startDate", { onChange: (e) => watch("endDate") < e.target.value && setValue("endDate", e.target.value) })} />
        </Field>
        <Field label="To" htmlFor="ex-end" error={formState.errors.endDate?.message}>
          <Input id="ex-end" type="date" min={startDate} {...register("endDate")} />
        </Field>
      </div>
      <label className="flex items-center justify-between gap-3 text-callout">
        All day
        <Switch checked={allDay} onCheckedChange={(v) => setValue("allDay", v)} />
      </label>
      {!allDay && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start time" htmlFor="ex-st">
            <Input id="ex-st" type="time" step={900} {...register("startTime")} />
          </Field>
          <Field label="End time" htmlFor="ex-et" error={formState.errors.endTime?.message}>
            <Input id="ex-et" type="time" step={900} {...register("endTime")} />
          </Field>
        </div>
      )}
      <Field label="Reason" htmlFor="ex-reason" optional description="Visible to your team only.">
        <Input id="ex-reason" placeholder="e.g. Vacation, training" {...register("reason")} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>Add</Button>
      </div>
    </form>
  );
}
