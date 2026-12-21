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
import { CURRENCIES, TIMEZONES } from "@/lib/constants";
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
              <CardTitle>Branding</CardTitle>
              <CardDescription>Shown on your booking page and in search results. JPG, PNG or WebP up to 5 MB.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-[auto_1fr]">
            <div>
              <div className="mb-2 text-subhead font-medium">Logo</div>
              <ImageUpload bucket="business-media" folder={business.id} value={logo} onChange={setLogo} label="Logo" />
            </div>
            <div className="min-w-0">
              <div className="mb-2 text-subhead font-medium">Cover photo</div>
              <ImageUpload bucket="business-media" folder={business.id} value={cover} onChange={setCover} aspect="wide" label="Cover" className="w-full" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>About</CardTitle>
              <CardDescription>Help customers understand what you offer.</CardDescription>
            </div>
            <Link href={`/b/${business.slug}`} target="_blank" className="inline-flex shrink-0 items-center gap-1 text-subhead text-primary hover:underline">
              View page <ExternalLink className="size-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="grid gap-5">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field label="Business name" htmlFor="bp-name" error={formState.errors.name?.message}>
                <Input id="bp-name" {...register("name")} />
              </Field>
              <Field label="Category" htmlFor="bp-category" error={formState.errors.categoryId?.message}>
                <NativeSelect id="bp-category" {...register("categoryId")}>
                  <option value="">Choose…</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </NativeSelect>
              </Field>
            </div>
            <Field label="Booking page address" htmlFor="bp-slug" error={formState.errors.slug?.message} description={`/b/${slug}${slug !== business.slug ? " · old links will stop working" : ""}`}>
              <Input id="bp-slug" {...register("slug")} />
            </Field>
            <Field label="Tagline" htmlFor="bp-tagline" optional error={formState.errors.tagline?.message}>
              <Input id="bp-tagline" maxLength={140} {...register("tagline")} />
            </Field>
            <Field label="Description" htmlFor="bp-description" optional error={formState.errors.description?.message}>
              <Textarea id="bp-description" rows={5} {...register("description")} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Location & contact</CardTitle>
              <CardDescription>Customers see these details on your booking page.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field label="Phone" htmlFor="bp-phone" optional><Input id="bp-phone" type="tel" {...register("phone")} /></Field>
            <Field label="Email" htmlFor="bp-email" optional error={formState.errors.email?.message}><Input id="bp-email" type="email" {...register("email")} /></Field>
            <Field label="Website" htmlFor="bp-website" optional error={formState.errors.website?.message} className="sm:col-span-2"><Input id="bp-website" type="url" placeholder="https://" {...register("website")} /></Field>
            <Field label="Street address" htmlFor="bp-address" optional className="sm:col-span-2"><Input id="bp-address" {...register("addressLine")} /></Field>
            <Field label="City" htmlFor="bp-city" optional><Input id="bp-city" {...register("city")} /></Field>
            <Field label="State / region" htmlFor="bp-region" optional><Input id="bp-region" {...register("region")} /></Field>
            <Field label="Postal code" htmlFor="bp-postal" optional><Input id="bp-postal" {...register("postalCode")} /></Field>
            <Field label="Country" htmlFor="bp-country" optional><Input id="bp-country" {...register("country")} /></Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Regional settings</CardTitle>
              <CardDescription>All availability is calculated in this time zone.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field
              label="Time zone"
              htmlFor="bp-tz"
              description={timezone !== business.timezone ? "Working hours stay the same local times; existing appointments keep their exact time." : undefined}
            >
              <NativeSelect id="bp-tz" {...register("timezone")}>
                {timezones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Currency" htmlFor="bp-currency" description="Applies to new bookings; past bookings keep their original price.">
              <NativeSelect id="bp-currency" {...register("currency")}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </NativeSelect>
            </Field>
          </CardContent>
          {canManage && (
            <CardFooter className="sticky bottom-20 z-10 rounded-b-2xl bg-surface/95 backdrop-blur lg:bottom-0">
              <span className="mr-auto text-footnote text-muted-foreground">{dirty ? "You have unsaved changes" : "All changes saved"}</span>
              <Button type="submit" loading={pending} disabled={!dirty}>Save profile</Button>
            </CardFooter>
          )}
        </Card>
      </fieldset>
    </form>
  );
}
