import type { Metadata } from "next";
import { Suspense } from "react";
import { TeamManager } from "@/components/dashboard/team-manager";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { db, requireBusiness } from "@/lib/auth";
import { TeamAccess, type TeamInvitation, type TeamMember } from "@/components/dashboard/team-access";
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
  const { business, isManager, profile } = await requireBusiness();
  const [team, services, exceptions] = await Promise.all([
    getStaffEmployees(business.id),
    getStaffServices(business.id),
    getScheduleExceptions(business.id, new Date()),
  ]);
  const [members, invitations] = isManager
    ? await db((tx) =>
        Promise.all([
          tx<TeamMember[]>`
            select m.user_id, p.full_name, p.email, p.avatar_url, m.role
            from public.business_members m join public.profiles p on p.id = m.user_id
            where m.business_id = ${business.id}
            order by case m.role when 'owner' then 0 when 'manager' then 1 else 2 end, p.full_name`,
          tx<TeamInvitation[]>`
            select id, email, role, expires_at from public.business_invitations
            where business_id = ${business.id} and accepted_at is null and expires_at > now()
            order by created_at desc`,
        ]),
      )
    : [[], []];
  return (
    <div className="grid gap-8">
    <TeamManager
      businessId={business.id}
      timezone={business.timezone}
      today={todayInZone(business.timezone)}
      team={team}
      services={services}
      exceptions={exceptions}
      canManage={isManager}
    />
      {isManager && (
        <TeamAccess businessId={business.id} currentUserId={profile.id} members={[...members]} invitations={[...invitations]} />
      )}
    </div>
  );
}
