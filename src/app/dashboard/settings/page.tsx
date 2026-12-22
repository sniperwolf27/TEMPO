import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingPoliciesForm, ClosuresCard, OpeningHoursForm } from "@/components/dashboard/business-settings";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { db, requireBusiness } from "@/lib/auth";
import { asSystem } from "@/lib/db";
import { CalendarSyncCard } from "@/components/dashboard/calendar-sync";
import { todayInZone } from "@/lib/format";
import { getScheduleExceptions } from "@/lib/queries/business";
import type { Tables } from "@/lib/database.types";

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
  const { business, isManager, profile } = await requireBusiness();
  const [{ hours, settings }, exceptions] = await Promise.all([
    db(async (tx) => ({
      hours: await tx<{ weekday: number; opens_at: string; closes_at: string }[]>`
        select weekday, opens_at, closes_at from public.business_hours where business_id = ${business.id}`,
      settings: (await tx<Tables<"business_settings">[]>`select * from public.business_settings where business_id = ${business.id}`)[0],
    })),
    getScheduleExceptions(business.id, new Date()),
  ]);
  const [{ has_feed: hasFeed }] = await asSystem((tx) => tx<{ has_feed: boolean }[]>`
    select exists (select 1 from public.calendar_feeds where business_id = ${business.id} and user_id = ${profile.id}) as has_feed`);
  return (
    <div className="grid gap-6">
      {!isManager && (
        <p className="rounded-xl bg-fill/50 px-4 py-3 text-subhead text-secondary-foreground">Tienes acceso de solo lectura. Pide al dueño o a un encargado que haga los cambios.</p>
      )}
      <OpeningHoursForm businessId={business.id} hours={[...hours]} canManage={isManager} timezone={business.timezone} />
      <ClosuresCard
        businessId={business.id}
        timezone={business.timezone}
        today={todayInZone(business.timezone)}
        exceptions={exceptions.filter((x) => !x.employee_id)}
        canManage={isManager}
      />
      {settings && <BookingPoliciesForm businessId={business.id} settings={settings} canManage={isManager} />}
      <CalendarSyncCard businessId={business.id} hasFeed={hasFeed} />
    </div>
  );
}
