import type { Metadata } from "next";
import { Suspense } from "react";
import { CategoriesManager } from "@/components/admin/categories-manager";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Categories · Admin" };

export default function AdminCategoriesPage() {
  return (
    <div className="animate-fade-in">
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Categories />
      </Suspense>
    </div>
  );
}

async function Categories() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("business_categories").select("*, businesses(count)").order("sort_order").order("name");
  if (error) throw new Error(error.message);
  const categories = (data ?? []).map(({ businesses, ...c }) => ({ ...c, businesses: (businesses as unknown as { count: number }[])[0]?.count ?? 0 }));
  return <CategoriesManager categories={categories} />;
}
