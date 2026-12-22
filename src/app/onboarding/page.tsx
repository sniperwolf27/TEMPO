import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CreateBusinessForm } from "@/components/dashboard/create-business-form";
import { Logo } from "@/components/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { db, getMemberships, requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Configura tu negocio" };

export default function OnboardingPage() {
  return (
    <div className="min-h-dvh">
      <header className="flex h-16 items-center justify-between px-5 sm:px-8">
        <Logo />
        <Link href="/account" className="text-subhead text-secondary-foreground hover:text-foreground">
          Omitir por ahora
        </Link>
      </header>
      <main className="mx-auto max-w-xl px-4 pt-6 pb-20">
        <div className="mb-8 text-center">
          <p className="text-subhead font-medium text-primary">Crea tu negocio</p>
          <h1 className="mt-1 text-title-1">Cuéntanos sobre tu negocio</h1>
          <p className="mt-2 text-body text-secondary-foreground">Después podrás añadir servicios, miembros del equipo y el horario.</p>
        </div>
        <div className="rounded-3xl border border-border-subtle bg-surface p-6 shadow-card sm:p-8">
          <Suspense fallback={<Skeleton className="h-[520px]" />}>
            <OnboardingForm />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

async function OnboardingForm() {
  const profile = await requireUser("/onboarding");
  const [{ categories, settings }, memberships] = await Promise.all([
    db(async (tx) => ({
      categories: await tx<{ id: string; name: string }[]>`
        select id, name from public.business_categories where is_active order by sort_order, name`,
      settings: (
        await tx<{ allow_business_signup: boolean; require_business_approval: boolean; default_timezone: string; default_currency: string }[]>`
          select allow_business_signup, require_business_approval, default_timezone, default_currency from public.platform_settings limit 1`
      )[0],
    })),
    getMemberships(),
  ]);
  if (settings && !settings.allow_business_signup && profile.role !== "admin") {
    return (
      <div className="text-center">
        <h2 className="text-headline">El registro está pausado</h2>
        <p className="mt-1 text-callout text-secondary-foreground">El registro de nuevos negocios está cerrado temporalmente. Vuelve a intentarlo pronto.</p>
      </div>
    );
  }
  return (
    <>
      {memberships.length > 0 && (
        <p className="mb-5 text-center text-subhead text-secondary-foreground">
          ¿Añades otra sede? <Link href="/dashboard" className="text-primary hover:underline">Volver al panel</Link>
        </p>
      )}
      <CreateBusinessForm
        categories={[...categories]}
        defaultTimezone={profile.timezone !== "UTC" ? profile.timezone : (settings?.default_timezone ?? "America/New_York")}
        defaultCurrency={settings?.default_currency ?? "USD"}
        requiresApproval={settings?.require_business_approval ?? true}
      />
    </>
  );
}
