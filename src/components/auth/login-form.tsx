"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { FormAlert } from "@/components/auth/auth-card";
import { applyFieldErrors } from "@/lib/forms";
import { signInSchema, type SignInInput } from "@/lib/validation/auth";

const LINK_ERRORS: Record<string, string> = {
  link_expired: "El enlace no es válido o ha caducado. Inténtalo de nuevo.",
  inactive: "Esta cuenta ha sido desactivada.",
};

export function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? undefined;
  const [error, setError] = useState<string | null>(LINK_ERRORS[params.get("error") ?? ""] ?? null);
  const [pending, startTransition] = useTransition();
  const form = useForm<SignInInput>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "", next } });
  const { register, handleSubmit, formState } = form;

  const onSubmit = handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const result = await signIn({ ...values, next });
      if (result && !result.ok) {
        setError(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      }
    }),
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormAlert message={error} />
      <Field label="Correo electrónico" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" autoFocus aria-invalid={!!formState.errors.email} {...register("email")} />
      </Field>
      <Field
        label={
          <span className="flex w-full items-center justify-between">
            Contraseña
            <Link href="/forgot-password" className="text-footnote font-normal text-primary hover:underline">
              ¿La olvidaste?
            </Link>
          </span>
        }
        htmlFor="password"
        error={formState.errors.password?.message}
      >
        <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!formState.errors.password} {...register("password")} />
      </Field>
      <Button type="submit" size="lg" className="mt-2 w-full" loading={pending}>
        Iniciar sesión
      </Button>
    </form>
  );
}
