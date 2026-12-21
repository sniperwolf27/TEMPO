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
import { CURRENCIES, TIMEZONES } from "@/lib/constants";
import { applyFieldErrors } from "@/lib/forms";
import type { Tables } from "@/lib/supabase/database.types";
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
            <CardDescription>Shown in emails and the footer.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Platform name" htmlFor="ps-name" error={formState.errors.platformName?.message}><Input id="ps-name" {...register("platformName")} /></Field>
          <Field label="Support email" htmlFor="ps-email" error={formState.errors.supportEmail?.message}><Input id="ps-email" type="email" {...register("supportEmail")} /></Field>
          <Field label="Default time zone" htmlFor="ps-tz" description="Suggested to new businesses.">
            <NativeSelect id="ps-tz" {...register("defaultTimezone")}>
              {TIMEZONES.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Default currency" htmlFor="ps-cur">
            <NativeSelect id="ps-cur" {...register("defaultCurrency")}>
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </NativeSelect>
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Business onboarding</CardTitle>
            <CardDescription>Control who can list a business on the marketplace.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2">
          <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
            <span>
              <span className="block text-callout font-medium">Allow new business sign-ups</span>
              <span className="block text-footnote text-muted-foreground">When off, the business registration option is hidden and blocked.</span>
            </span>
            <Switch checked={v.allowBusinessSignup} onCheckedChange={(x) => setValue("allowBusinessSignup", x, { shouldDirty: true })} />
          </label>
          <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
            <span>
              <span className="block text-callout font-medium">Require approval</span>
              <span className="block text-footnote text-muted-foreground">New businesses stay hidden until an admin approves them.</span>
            </span>
            <Switch checked={v.requireBusinessApproval} onCheckedChange={(x) => setValue("requireBusinessApproval", x, { shouldDirty: true })} />
          </label>
        </CardContent>
        <CardFooter>
          <Button type="submit" loading={pending} disabled={!formState.isDirty}>Save settings</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
