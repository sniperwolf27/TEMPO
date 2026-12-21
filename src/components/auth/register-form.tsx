"use client";

import { useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, CalendarCheck, MailCheck } from "lucide-react";
import { signUp } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { FormAlert } from "@/components/auth/auth-card";
import { applyFieldErrors } from "@/lib/forms";
import { cn } from "@/lib/utils";
import { signUpSchema, type SignUpInput } from "@/lib/validation/auth";

export function RegisterForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? undefined;
  const [error, setError] = useState<string | null>(null);
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      accountType: params.get("type") === "business" ? "business" : "customer",
      next,
    },
  });
  const { register, handleSubmit, formState, watch, setValue } = form;
  const accountType = watch("accountType");

  const onSubmit = handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const result = await signUp({ ...values, timezone, next });
      if (!result) return;
      if (!result.ok) {
        setError(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      } else if (result.data?.needsConfirmation) {
        setConfirmEmail(values.email);
      }
    }),
  );

  if (confirmEmail) {
    return (
      <div className="py-4 text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary-tint text-primary">
          <MailCheck className="size-6" />
        </div>
        <h2 className="text-headline">Revisa tu bandeja de entrada</h2>
        <p className="mt-1 text-callout text-secondary-foreground">
          Enviamos un enlace de confirmación a <span className="font-medium text-foreground">{confirmEmail}</span>.
        </p>
      </div>
    );
  }

  const types = [
    { value: "customer", label: "Reservar citas", icon: CalendarCheck },
    { value: "business", label: "Gestionar un negocio", icon: Building2 },
  ] as const;

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormAlert message={error} />
      <fieldset>
        <legend className="mb-1.5 text-subhead font-medium">Quiero</legend>
        <div className="grid grid-cols-2 gap-2">
          {types.map((t) => (
            <label
              key={t.value}
              className={cn(
                "flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-center text-subhead font-medium transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-ring",
                accountType === t.value
                  ? "border-primary bg-primary-tint text-primary"
                  : "border-border text-secondary-foreground hover:bg-fill/50",
              )}
            >
              <input
                type="radio"
                className="sr-only"
                value={t.value}
                checked={accountType === t.value}
                onChange={() => setValue("accountType", t.value)}
              />
              <t.icon className="size-5" />
              {t.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Nombre completo" htmlFor="fullName" error={formState.errors.fullName?.message}>
        <Input id="fullName" autoComplete="name" aria-invalid={!!formState.errors.fullName} {...register("fullName")} />
      </Field>
      <Field label="Correo electrónico" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!formState.errors.email} {...register("email")} />
      </Field>
      <Field
        label="Contraseña"
        htmlFor="password"
        error={formState.errors.password?.message}
        description="Al menos 8 caracteres, con una letra y un número."
      >
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!formState.errors.password} {...register("password")} />
      </Field>
      <Button type="submit" size="lg" className="mt-2 w-full" loading={pending}>
        {accountType === "business" ? "Continuar con la configuración del negocio" : "Crear cuenta"}
      </Button>
      <p className="text-center text-footnote text-muted-foreground">
        Al continuar aceptas los términos y la política de privacidad de Tempo.
      </p>
    </form>
  );
}
