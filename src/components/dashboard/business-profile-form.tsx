"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { updateBusinessProfile } from "@/actions/business";
import { FormAlert } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ImageUpload } from "@/components/ui/image-upload";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { TIMEZONES } from "@/lib/constants";
import { CurrencyOptions } from "@/components/ui/currency-options";
import { applyFieldErrors } from "@/lib/forms";
import type { Tables } from "@/lib/supabase/database.types";
import { businessProfileSchema, type BusinessProfileInput } from "@/lib/validation/business";

export function BusinessProfileForm({
  business,
  categories,
  canManage,
}: {
  business: Tables<"businesses">;
  categories: { id: string; name: string }[];
  canManage: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [logo, setLogo] = useState<string | null>(business.logo_url);
  const [cover, setCover] = useState<string | null>(business.cover_url);
  const [pending, start] = useTransition();
  const form = useForm<BusinessProfileInput>({
    resolver: zodResolver(businessProfileSchema),
    defaultValues: {
      name: business.name,
      slug: business.slug,
      categoryId: business.category_id ?? "",
      tagline: business.tagline,
      description: business.description,
      email: business.email ?? "",
      phone: business.phone ?? "",
      website: business.website ?? "",
      addressLine: business.address_line,
      city: business.city,
      region: business.region,
      postalCode: business.postal_code,
      country: business.country,
      timezone: business.timezone,
      currency: business.currency,
    },
  });
  const { register, handleSubmit, formState, watch } = form;
  const slug = watch("slug");
  const timezone = watch("timezone");
  const timezones = (TIMEZONES as readonly string[]).includes(business.timezone) ? TIMEZONES : [business.timezone, ...TIMEZONES];
  const dirty = formState.isDirty || logo !== business.logo_url || cover !== business.cover_url;

  const onSubmit = handleSubmit((values) =>
    start(async () => {
      setError(null);
      const result = await updateBusinessProfile(business.id, { ...values, logoUrl: logo, coverUrl: cover });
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
    <form onSubmit={onSubmit} noValidate>
      <fieldset disabled={!canManage} className="grid gap-6">
        <FormAlert message={error} />
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Imagen</CardTitle>
              <CardDescription>Se muestran en tu página de reservas y en los resultados de búsqueda. JPG, PNG o WebP de hasta 5 MB.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-[auto_1fr]">
            <div>
              <div className="mb-2 text-subhead font-medium">Logo</div>
              <ImageUpload bucket="business-media" folder={business.id} value={logo} onChange={setLogo} label="Logo" />
            </div>
            <div className="min-w-0">
              <div className="mb-2 text-subhead font-medium">Foto de portada</div>
              <ImageUpload bucket="business-media" folder={business.id} value={cover} onChange={setCover} aspect="wide" label="Portada" className="w-full" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Acerca de</CardTitle>
              <CardDescription>Ayuda a tus clientes a entender lo que ofreces.</CardDescription>
            </div>
            <Link href={`/b/${business.slug}`} target="_blank" className="inline-flex shrink-0 items-center gap-1 text-subhead text-primary hover:underline">
              Ver página <ExternalLink className="size-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="grid gap-5">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field label="Nombre del negocio" htmlFor="bp-name" error={formState.errors.name?.message}>
                <Input id="bp-name" {...register("name")} />
              </Field>
              <Field label="Categoría" htmlFor="bp-category" error={formState.errors.categoryId?.message}>
                <NativeSelect id="bp-category" {...register("categoryId")}>
                  <option value="">Elige…</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </NativeSelect>
              </Field>
            </div>
            <Field label="Dirección de la página de reservas" htmlFor="bp-slug" error={formState.errors.slug?.message} description={`/b/${slug}${slug !== business.slug ? " · los enlaces antiguos dejarán de funcionar" : ""}`}>
              <Input id="bp-slug" {...register("slug")} />
            </Field>
            <Field label="Lema" htmlFor="bp-tagline" optional error={formState.errors.tagline?.message}>
              <Input id="bp-tagline" maxLength={140} {...register("tagline")} />
            </Field>
            <Field label="Descripción" htmlFor="bp-description" optional error={formState.errors.description?.message}>
              <Textarea id="bp-description" rows={5} {...register("description")} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Ubicación y contacto</CardTitle>
              <CardDescription>Los clientes ven estos datos en tu página de reservas.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field label="Teléfono" htmlFor="bp-phone" optional><Input id="bp-phone" type="tel" {...register("phone")} /></Field>
            <Field label="Correo" htmlFor="bp-email" optional error={formState.errors.email?.message}><Input id="bp-email" type="email" {...register("email")} /></Field>
            <Field label="Sitio web" htmlFor="bp-website" optional error={formState.errors.website?.message} className="sm:col-span-2"><Input id="bp-website" type="url" placeholder="https://" {...register("website")} /></Field>
            <Field label="Dirección" htmlFor="bp-address" optional className="sm:col-span-2"><Input id="bp-address" {...register("addressLine")} /></Field>
            <Field label="Ciudad" htmlFor="bp-city" optional><Input id="bp-city" {...register("city")} /></Field>
            <Field label="Estado / provincia" htmlFor="bp-region" optional><Input id="bp-region" {...register("region")} /></Field>
            <Field label="Código postal" htmlFor="bp-postal" optional><Input id="bp-postal" {...register("postalCode")} /></Field>
            <Field label="País" htmlFor="bp-country" optional><Input id="bp-country" {...register("country")} /></Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Configuración regional</CardTitle>
              <CardDescription>Toda la disponibilidad se calcula en esta zona horaria.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field
              label="Zona horaria"
              htmlFor="bp-tz"
              description={timezone !== business.timezone ? "El horario laboral mantiene las mismas horas locales; las citas existentes conservan su hora exacta." : undefined}
            >
              <NativeSelect id="bp-tz" {...register("timezone")}>
                {timezones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Moneda" htmlFor="bp-currency" description="Se usa para los precios y las nuevas reservas; las reservas anteriores conservan su moneda original.">
              <NativeSelect id="bp-currency" {...register("currency")}>
                <CurrencyOptions current={business.currency} />
              </NativeSelect>
            </Field>
          </CardContent>
          {canManage && (
            <CardFooter className="sticky bottom-20 z-10 rounded-b-2xl bg-surface/95 backdrop-blur lg:bottom-0">
              <span className="mr-auto text-footnote text-muted-foreground">{dirty ? "Tienes cambios sin guardar" : "Todo está guardado"}</span>
              <Button type="submit" loading={pending} disabled={!dirty}>Guardar perfil</Button>
            </CardFooter>
          )}
        </Card>
      </fieldset>
    </form>
  );
}
