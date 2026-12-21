import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingPoliciesForm, ClosuresCard, OpeningHoursForm } from "@/components/dashboard/business-settings";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { requireBusiness } from "@/lib/auth";
import { todayInZone } from "@/lib/format";
import { getScheduleExceptions } from "@/lib/queries/business";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ajustes del negocio" };

export default function BusinessSettingsPage() {
  return (
    <div className="mx-auto max-w-3xl animate-fade-in">
      <PageHeader title="Ajustes" description="Horario, cierres y las reglas con las que reservan tus clientes." />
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
        <p className="rounded-xl bg-fill/50 px-4 py-3 text-subhead text-secondary-foreground">Tienes acceso de solo lectura. Pide al dueño o a un encargado que haga los cambios.</p>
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
