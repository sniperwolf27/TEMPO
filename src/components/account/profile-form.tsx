"use client";

import { useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { updateProfile } from "@/actions/profile";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { ImageUpload } from "@/components/ui/image-upload";
import { Input, NativeSelect } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { TIMEZONES } from "@/lib/constants";
import { applyFieldErrors } from "@/lib/forms";
import { profileSchema, type ProfileInput } from "@/lib/validation/catalog";

export function ProfileForm({ userId, email, defaults }: { userId: string; email: string; defaults: ProfileInput }) {
  const [pending, start] = useTransition();
  const form = useForm<ProfileInput>({ resolver: zodResolver(profileSchema), defaultValues: defaults });
  const { register, handleSubmit, formState, control } = form;
  const zones = TIMEZONES.includes(defaults.timezone as (typeof TIMEZONES)[number]) ? TIMEZONES : [defaults.timezone, ...TIMEZONES];

  const onSubmit = handleSubmit((values) =>
    start(async () => {
      const result = await updateProfile(values);
      if (result.ok) {
        toast.success("Perfil guardado");
        form.reset(values);
      } else {
        toast.error(result.error);
        applyFieldErrors(form.setError, result.fieldErrors);
      }
    }),
  );

  return (
    <form onSubmit={onSubmit} noValidate>
      <Card>
        <CardContent className="grid gap-5 pt-6">
          <Controller
            control={control}
            name="avatarUrl"
            render={({ field }) => (
              <ImageUpload bucket="avatars" folder={userId} value={field.value} onChange={(url) => field.onChange(url ?? "")} shape="circle" label="Subir foto" />
            )}
          />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field label="Nombre completo" htmlFor="fullName" error={formState.errors.fullName?.message}>
              <Input id="fullName" autoComplete="name" {...register("fullName")} />
            </Field>
            <Field label="Correo electrónico" htmlFor="email" description="Contacta con soporte para cambiar tu correo de acceso.">
              <Input id="email" value={email} disabled readOnly />
            </Field>
            <Field label="Teléfono" htmlFor="phone" optional error={formState.errors.phone?.message} description="Se comparte con los negocios en los que reservas.">
              <Input id="phone" type="tel" autoComplete="tel" {...register("phone")} />
            </Field>
            <Field label="Zona horaria" htmlFor="timezone" error={formState.errors.timezone?.message}>
              <NativeSelect id="timezone" {...register("timezone")}>
                {zones.map((z) => (
                  <option key={z} value={z}>{z.replace(/_/g, " ")}</option>
                ))}
              </NativeSelect>
            </Field>
          </div>
        </CardContent>
        <CardFooter>
          <Button type="submit" loading={pending} disabled={!formState.isDirty}>
            Guardar cambios
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
