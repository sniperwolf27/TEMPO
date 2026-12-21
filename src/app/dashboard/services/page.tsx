import type { Metadata } from "next";
import { Suspense } from "react";
import { ServicesManager } from "@/components/dashboard/services-manager";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { requireBusiness } from "@/lib/auth";
import { getStaffEmployees, getStaffServices } from "@/lib/queries/business";

export const metadata: Metadata = { title: "Servicios" };

export default function ServicesPage() {
  return (
    <div className="animate-fade-in">
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Services />
      </Suspense>
    </div>
  );
}

async function Services() {
  const { business, isManager } = await requireBusiness();
  const [services, team] = await Promise.all([getStaffServices(business.id), getStaffEmployees(business.id)]);
  return <ServicesManager businessId={business.id} currency={business.currency} services={services} team={team} canManage={isManager} />;
}
