import type { Metadata } from "next";
import { Suspense } from "react";
import { BusinessProfileForm } from "@/components/dashboard/business-profile-form";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { requireBusiness } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Business profile" };

export default function BusinessProfilePage() {
  return (
    <div className="mx-auto max-w-3xl animate-fade-in">
      <PageHeader title="Business profile" description="How your business appears to customers on Tempo." />
      <Suspense fallback={<PageSkeleton variant="form" />}>
        <Profile />
      </Suspense>
    </div>
  );
}

async function Profile() {
  const { business, isManager } = await requireBusiness();
  const supabase = await createClient();
  const { data: categories } = await supabase.from("business_categories").select("id, name").eq("is_active", true).order("sort_order");
  return <BusinessProfileForm key={business.updated_at} business={business} categories={categories ?? []} canManage={isManager} />;
}
