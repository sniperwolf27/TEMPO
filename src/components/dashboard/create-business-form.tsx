"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createBusiness } from "@/actions/business";
import { FormAlert } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { TIMEZONES } from "@/lib/constants";
import { CurrencyOptions } from "@/components/ui/currency-options";
import { applyFieldErrors } from "@/lib/forms";
import { slugify } from "@/lib/utils";
import { createBusinessSchema, type CreateBusinessInput } from "@/lib/validation/business";

export function CreateBusinessForm({
  categories,
  defaultTimezone,
  defaultCurrency,
  requiresApproval,
}: {
  categories: { id: string; name: string }[];
  defaultTimezone: string;
  defaultCurrency: string;
  requiresApproval: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [pending, start] = useTransition();
  const browserTz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : defaultTimezone;
  const tz = (TIMEZONES as readonly string[]).includes(browserTz) ? browserTz : defaultTimezone;
  const form = useForm<CreateBusinessInput>({
    resolver: zodResolver(createBusinessSchema),
    defaultValues: { name: "", slug: "", categoryId: "", tagline: "", city: "", country: "", timezone: tz, currency: defaultCurrency },
  });
  const { register, handleSubmit, formState, setValue, watch } = form;
  const slug = watch("slug");

  const onSubmit = handleSubmit((values) =>
    start(async () => {
      setError(null);
      const result = await createBusiness(values);
      if (result && !result.ok) {
        setError(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      }
    }),
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <FormAlert message={error} />
      <Field label="Nombre del negocio" htmlFor="name" error={formState.errors.name?.message}>
        <Input
          id="name"
          autoFocus
          {...register("name", {
            onChange: (e) => !slugTouched && setValue("slug", slugify(e.target.value), { shouldValidate: false }),
          })}
        />
      </Field>
      <Field label="Dirección de tu página de reservas" htmlFor="slug" error={formState.errors.slug?.message} description={`Tus clientes reservarán en /b/${slug || "tu-negocio"}`}>
        <Input id="slug" {...register("slug", { onChange: () => setSlugTouched(true) })} />
      </Field>
      <Field label="Categoría" htmlFor="categoryId" error={formState.errors.categoryId?.message}>
        <NativeSelect id="categoryId" {...register("categoryId")}>
          <option value="">Elige una categoría…</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Lema" htmlFor="tagline" optional error={formState.errors.tagline?.message}>
        <Input id="tagline" placeholder="Una frase que describa lo que haces" {...register("tagline")} />
      </Field>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Ciudad" htmlFor="city" optional>
          <Input id="city" {...register("city")} />
        </Field>
        <Field label="País" htmlFor="country" optional>
          <Input id="country" {...register("country")} />
        </Field>
        <Field label="Zona horaria" htmlFor="timezone" error={formState.errors.timezone?.message}>
          <NativeSelect id="timezone" {...register("timezone")}>
            {TIMEZONES.map((z) => (
              <option key={z} value={z}>{z.replace(/_/g, " ")}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Moneda" htmlFor="currency" description="Puedes cambiarla después en el perfil del negocio.">
          <NativeSelect id="currency" {...register("currency")}>
            <CurrencyOptions />
          </NativeSelect>
        </Field>
      </div>
      {requiresApproval && (
        <p className="rounded-xl bg-fill/60 px-4 py-3 text-subhead text-secondary-foreground">
          El equipo de Tempo revisa los nuevos negocios antes de publicarlos. Mientras tanto, puedes configurar tus servicios y tu equipo.
        </p>
      )}
      <Button type="submit" size="lg" loading={pending} className="mt-1">
        Crear negocio
      </Button>
    </form>
  );
}
