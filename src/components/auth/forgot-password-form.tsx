"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { requestPasswordReset } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { FormAlert } from "@/components/auth/auth-card";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@/lib/validation/auth";

export function ForgotPasswordForm() {
  const [message, setMessage] = useState<{ text: string; tone: "success" | "destructive" } | null>(null);
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, formState } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = handleSubmit((values) =>
    startTransition(async () => {
      const result = await requestPasswordReset(values);
      setMessage(result.ok ? { text: result.message ?? "Revisa tu correo.", tone: "success" } : { text: result.error, tone: "destructive" });
    }),
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormAlert message={message?.text} tone={message?.tone} />
      <Field label="Correo electrónico" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" autoFocus aria-invalid={!!formState.errors.email} {...register("email")} />
      </Field>
      <Button type="submit" size="lg" className="mt-2 w-full" loading={pending}>
        Enviar enlace
      </Button>
    </form>
  );
}
