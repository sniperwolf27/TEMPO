"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import { resetPassword } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { FormAlert } from "@/components/auth/auth-card";
import { applyFieldErrors } from "@/lib/forms";
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/validation/auth";

export function ResetPasswordForm({ token, redirectTo = "/account" }: { token: string; redirectTo?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { token, password: "", confirm: "" } });
  const { register, handleSubmit, formState } = form;

  const onSubmit = handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const result = await resetPassword({ ...values, token });
      if (result.ok) setDone(true);
      else {
        setError(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      }
    }),
  );

  if (done) {
    return (
      <div className="py-2 text-center">
        <CheckCircle2 className="mx-auto mb-3 size-10 text-success-solid" />
        <p className="text-callout text-secondary-foreground">Tu contraseña se actualizó.</p>
        <Button asChild size="lg" className="mt-5 w-full">
          <Link href={redirectTo}>Continuar</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormAlert message={error} />
      <Field label="Nueva contraseña" htmlFor="password" error={formState.errors.password?.message} description="Al menos 8 caracteres, con una letra y un número.">
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!formState.errors.password} {...register("password")} />
      </Field>
      <Field label="Confirmar contraseña" htmlFor="confirm" error={formState.errors.confirm?.message}>
        <Input id="confirm" type="password" autoComplete="new-password" aria-invalid={!!formState.errors.confirm} {...register("confirm")} />
      </Field>
      <Button type="submit" size="lg" className="mt-2 w-full" loading={pending}>
        Actualizar contraseña
      </Button>
    </form>
  );
}
