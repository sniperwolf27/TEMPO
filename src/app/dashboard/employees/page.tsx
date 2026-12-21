import type { Metadata } from "next";
import { Suspense } from "react";
import { TeamManager } from "@/components/dashboard/team-manager";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { requireBusiness } from "@/lib/auth";
import { todayInZone } from "@/lib/format";
import { getScheduleExceptions, getStaffEmployees, getStaffServices } from "@/lib/queries/business";

export const metadata: Metadata = { title: "Equipo" };

export default function TeamPage() {
  return (
    <div className="animate-fade-in">
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Team />
      </Suspense>
    </div>
  );
}

async function Team() {
  const { business, isManager } = await requireBusiness();
  const [team, services, exceptions] = await Promise.all([
    getStaffEmployees(business.id),
    getStaffServices(business.id),
    getScheduleExceptions(business.id, new Date()),
  ]);
  return (
    <TeamManager
      businessId={business.id}
      timezone={business.timezone}
      today={todayInZone(business.timezone)}
      team={team}
      services={services}
      exceptions={exceptions}
      canManage={isManager}
    />
  );
}
