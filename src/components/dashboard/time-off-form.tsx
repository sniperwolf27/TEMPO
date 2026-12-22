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
import { DateField } from "@/components/ui/date-field";
import { TimeSelect } from "@/components/ui/time-select";

/** Create a holiday / time-off / blocked period for the business or one team member. */
export function TimeOffForm({
  businessId,
  employeeId,
  today,
  timezone,
  onDone,
  kinds = ["time_off", "blocked"],
}: {
  businessId: string;
  employeeId?: string;
  today: string;
  timezone?: string;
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
        toast.success(values.kind === "holiday" ? "Cierre añadido" : "Ausencia añadida", { description: "Las reservas en línea quedan bloqueadas en ese periodo." });
        reset({ ...values, reason: "" });
        onDone?.();
      } else {
        setError(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      }
    }),
  );

  const labels: Record<ExceptionInput["kind"], string> = { holiday: "Festivo / cerrado", time_off: "Ausencia", blocked: "Tiempo bloqueado" };

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormAlert message={error} />
      {kinds.length > 1 && (
        <Field label="Tipo" htmlFor="ex-kind">
          <NativeSelect id="ex-kind" {...register("kind")}>
            {kinds.map((k) => <option key={k} value={k}>{labels[k]}</option>)}
          </NativeSelect>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Desde" htmlFor="ex-start" error={formState.errors.startDate?.message}>
          <DateField
            id="ex-start"
            min={today}
            value={watch("startDate")}
            onChange={(v) => {
              setValue("startDate", v, { shouldDirty: true, shouldValidate: true });
              if (watch("endDate") < v) setValue("endDate", v, { shouldDirty: true });
            }}
          />
        </Field>
        <Field label="Hasta" htmlFor="ex-end" error={formState.errors.endDate?.message}>
          <DateField id="ex-end" min={startDate} value={watch("endDate")} onChange={(v) => setValue("endDate", v, { shouldDirty: true, shouldValidate: true })} />
        </Field>
      </div>
      <label className="flex items-center justify-between gap-3 text-callout">
        Todo el día
        <Switch checked={allDay} onCheckedChange={(v) => setValue("allDay", v)} />
      </label>
      {!allDay && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Hora de inicio" htmlFor="ex-st">
            <TimeSelect id="ex-st" timezone={timezone} {...register("startTime")} />
          </Field>
          <Field label="Hora de fin" htmlFor="ex-et" error={formState.errors.endTime?.message}>
            <TimeSelect id="ex-et" timezone={timezone} {...register("endTime")} />
          </Field>
        </div>
      )}
      <Field label="Motivo" htmlFor="ex-reason" optional description="Solo lo ve tu equipo.">
        <Input id="ex-reason" placeholder="p. ej. Vacaciones, formación" {...register("reason")} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>Añadir</Button>
      </div>
    </form>
  );
}
