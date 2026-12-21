import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CreateBusinessForm } from "@/components/dashboard/create-business-form";
import { Logo } from "@/components/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { getMemberships, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Set up your business" };

export default function OnboardingPage() {
  return (
    <div className="min-h-dvh">
      <header className="flex h-16 items-center justify-between px-5 sm:px-8">
        <Logo />
        <Link href="/account" className="text-subhead text-secondary-foreground hover:text-foreground">
          Skip for now
        </Link>
      </header>
      <main className="mx-auto max-w-xl px-4 pt-6 pb-20">
        <div className="mb-8 text-center">
          <p className="text-subhead font-medium text-primary">Step 1 of 1</p>
          <h1 className="mt-1 text-title-1">Tell us about your business</h1>
          <p className="mt-2 text-body text-secondary-foreground">You can add services, team members and opening hours next.</p>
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
  const supabase = await createClient();
  const [{ data: categories }, { data: settings }, memberships] = await Promise.all([
    supabase.from("business_categories").select("id, name").eq("is_active", true).order("sort_order"),
    supabase.from("platform_settings").select("allow_business_signup, require_business_approval, default_timezone").single(),
    getMemberships(),
  ]);
  if (settings && !settings.allow_business_signup && profile.role !== "admin") {
    return (
      <div className="text-center">
        <h2 className="text-headline">Registrations are paused</h2>
        <p className="mt-1 text-callout text-secondary-foreground">New business sign-ups are temporarily closed. Please check back soon.</p>
      </div>
    );
  }
  return (
    <>
      {memberships.length > 0 && (
        <p className="mb-5 text-center text-subhead text-secondary-foreground">
          Adding another location? <Link href="/dashboard" className="text-primary hover:underline">Back to dashboard</Link>
        </p>
      )}
      <CreateBusinessForm
        categories={categories ?? []}
        defaultTimezone={profile.timezone !== "UTC" ? profile.timezone : (settings?.default_timezone ?? "America/New_York")}
        requiresApproval={settings?.require_business_approval ?? true}
      />
    </>
  );
}
