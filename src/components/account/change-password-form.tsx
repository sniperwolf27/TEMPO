"use client";

import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { changePassword } from "@/actions/profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { applyFieldErrors } from "@/lib/forms";

type Values = { current: string; password: string; confirm: string };

export function ChangePasswordForm() {
  const [pending, start] = useTransition();
  const form = useForm<Values>({ defaultValues: { current: "", password: "", confirm: "" } });
  const { register, handleSubmit, formState } = form;
  const onSubmit = handleSubmit((values) =>
    start(async () => {
      const result = await changePassword(values);
      if (result.ok) {
        toast.success("Contraseña actualizada");
        form.reset();
      } else {
        toast.error(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      }
    }),
  );
  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:max-w-sm" noValidate>
      <Field label="Contraseña actual" htmlFor="current" error={formState.errors.current?.message}>
        <Input id="current" type="password" autoComplete="current-password" {...register("current")} />
      </Field>
      <Field label="Nueva contraseña" htmlFor="new-password" error={formState.errors.password?.message} description="Al menos 8 caracteres, con una letra y un número.">
        <Input id="new-password" type="password" autoComplete="new-password" {...register("password")} />
      </Field>
      <Field label="Confirmar nueva contraseña" htmlFor="confirm" error={formState.errors.confirm?.message}>
        <Input id="confirm" type="password" autoComplete="new-password" {...register("confirm")} />
      </Field>
      <div>
        <Button type="submit" loading={pending}>Actualizar contraseña</Button>
      </div>
    </form>
  );
}
