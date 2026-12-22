"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { savePlatformSettings } from "@/actions/admin";
import { FormAlert } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { TIMEZONES } from "@/lib/constants";
import { CurrencyOptions } from "@/components/ui/currency-options";
import { applyFieldErrors } from "@/lib/forms";
import type { Tables } from "@/lib/database.types";
import { platformSettingsSchema, type PlatformSettingsInput } from "@/lib/validation/admin";

export function PlatformSettingsForm({ settings }: { settings: Tables<"platform_settings"> }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const form = useForm<PlatformSettingsInput>({
    resolver: zodResolver(platformSettingsSchema),
    defaultValues: {
      platformName: settings.platform_name,
      supportEmail: settings.support_email,
      allowBusinessSignup: settings.allow_business_signup,
      requireBusinessApproval: settings.require_business_approval,
      defaultTimezone: settings.default_timezone,
      defaultCurrency: settings.default_currency,
      planPrice: settings.plan_price,
      planPeriod: settings.plan_period,
      planNote: settings.plan_note,
      salesWhatsapp: settings.sales_whatsapp,
    },
  });
  const { register, handleSubmit, formState, watch, setValue } = form;
  const v = watch();
  const onSubmit = handleSubmit((values) =>
    start(async () => {
      setError(null);
      const r = await savePlatformSettings(values);
      if (r.ok) {
        toast.success(r.message);
        form.reset(values);
      } else {
        setError(r.error);
        applyFieldErrors(form.setError, r.fieldErrors);
      }
    }),
  );
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      <FormAlert message={error} />
      <Card>
        <CardHeader>
          <div>
            <CardTitle>General</CardTitle>
            <CardDescription>Se muestra en los correos y en el pie de página.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Nombre de la plataforma" htmlFor="ps-name" error={formState.errors.platformName?.message}><Input id="ps-name" {...register("platformName")} /></Field>
          <Field label="Correo de soporte" htmlFor="ps-email" error={formState.errors.supportEmail?.message}><Input id="ps-email" type="email" {...register("supportEmail")} /></Field>
          <Field label="Zona horaria predeterminada" htmlFor="ps-tz" description="Se sugiere a los negocios nuevos.">
            <NativeSelect id="ps-tz" {...register("defaultTimezone")}>
              {TIMEZONES.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Moneda predeterminada" htmlFor="ps-cur" description="Se propone a los negocios nuevos (cada negocio puede cambiarla) y se usa en los totales de la plataforma.">
            <NativeSelect id="ps-cur" {...register("defaultCurrency")}>
              <CurrencyOptions current={settings.default_currency} />
            </NativeSelect>
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Precio en la página de inicio</CardTitle>
            <CardDescription>
              Lo que ven los dueños de negocio antes de registrarse. El cobro lo haces tú (por ejemplo, en efectivo). Si dejas el
              precio vacío, se muestra «Escríbenos y te damos precio».
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Precio" htmlFor="ps-price" optional description="Tal como quieres que se vea, p. ej. RD$ 1,500">
            <Input id="ps-price" placeholder="RD$ 1,500" {...register("planPrice")} />
          </Field>
          <Field label="Periodo" htmlFor="ps-period">
            <Input id="ps-period" placeholder="al mes" {...register("planPeriod")} />
          </Field>
          <Field label="Nota" htmlFor="ps-note" optional className="sm:col-span-2" description="p. ej. «Primer mes gratis» o «Te lo dejamos configurado»">
            <Input id="ps-note" {...register("planNote")} />
          </Field>
          <Field label="WhatsApp de ventas" htmlFor="ps-wa" optional error={formState.errors.salesWhatsapp?.message} className="sm:col-span-2" description="Con código de país. Los interesados te escribirán aquí desde la página de inicio.">
            <Input id="ps-wa" type="tel" inputMode="tel" placeholder="+1 809 555 1234" {...register("salesWhatsapp")} />
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Alta de negocios</CardTitle>
            <CardDescription>Controla quién puede publicar un negocio en la plataforma.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2">
          <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
            <span>
              <span className="block text-callout font-medium">Permitir el registro de nuevos negocios</span>
              <span className="block text-footnote text-muted-foreground">Si está desactivado, la opción de registrar un negocio se oculta y se bloquea.</span>
            </span>
            <Switch checked={v.allowBusinessSignup} onCheckedChange={(x) => setValue("allowBusinessSignup", x, { shouldDirty: true })} />
          </label>
          <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
            <span>
              <span className="block text-callout font-medium">Requerir aprobación</span>
              <span className="block text-footnote text-muted-foreground">Los negocios nuevos permanecen ocultos hasta que un administrador los aprueba.</span>
            </span>
            <Switch checked={v.requireBusinessApproval} onCheckedChange={(x) => setValue("requireBusinessApproval", x, { shouldDirty: true })} />
          </label>
        </CardContent>
        <CardFooter>
          <Button type="submit" loading={pending} disabled={!formState.isDirty}>Guardar configuración</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
