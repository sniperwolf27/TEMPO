import type { Metadata } from "next";
import { Suspense } from "react";
import { BusinessProfileForm } from "@/components/dashboard/business-profile-form";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { db, requireBusiness } from "@/lib/auth";

export const metadata: Metadata = { title: "Perfil del negocio" };

export default function BusinessProfilePage() {
  return (
    <div className="mx-auto max-w-3xl animate-fade-in">
      <PageHeader title="Perfil del negocio" description="Cómo ven tu negocio los clientes en Tempo." />
      <Suspense fallback={<PageSkeleton variant="form" />}>
        <Profile />
      </Suspense>
    </div>
  );
}

async function Profile() {
  const { business, isManager } = await requireBusiness();
  const categories = await db((tx) => tx<{ id: string; name: string }[]>`
    select id, name from public.business_categories where is_active order by sort_order, name`);
  return <BusinessProfileForm key={business.updated_at} business={business} categories={[...categories]} canManage={isManager} />;
}
