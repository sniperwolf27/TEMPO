import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingPoliciesForm, ClosuresCard, OpeningHoursForm } from "@/components/dashboard/business-settings";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { requireBusiness } from "@/lib/auth";
import { todayInZone } from "@/lib/format";
import { getScheduleExceptions } from "@/lib/queries/business";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Business settings" };

export default function BusinessSettingsPage() {
  return (
    <div className="mx-auto max-w-3xl animate-fade-in">
      <PageHeader title="Settings" description="Opening hours, closures and the rules customers book under." />
      <Suspense fallback={<PageSkeleton variant="form" />}>
        <Settings />
      </Suspense>
    </div>
  );
}

async function Settings() {
  const { business, isManager } = await requireBusiness();
  const supabase = await createClient();
  const [{ data: hours }, { data: settings }, exceptions] = await Promise.all([
    supabase.from("business_hours").select("weekday, opens_at, closes_at").eq("business_id", business.id),
    supabase.from("business_settings").select("*").eq("business_id", business.id).single(),
    getScheduleExceptions(business.id, new Date()),
  ]);
  return (
    <div className="grid gap-6">
      {!isManager && (
        <p className="rounded-xl bg-fill/50 px-4 py-3 text-subhead text-secondary-foreground">You have view-only access. Ask the owner or a manager to make changes.</p>
      )}
      <OpeningHoursForm businessId={business.id} hours={hours ?? []} canManage={isManager} />
      <ClosuresCard
        businessId={business.id}
        timezone={business.timezone}
        today={todayInZone(business.timezone)}
        exceptions={exceptions.filter((x) => !x.employee_id)}
        canManage={isManager}
      />
      {settings && <BookingPoliciesForm businessId={business.id} settings={settings} canManage={isManager} />}
    </div>
  );
}
