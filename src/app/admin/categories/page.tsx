import type { Metadata } from "next";
import { Suspense } from "react";
import { CategoriesManager } from "@/components/admin/categories-manager";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/auth";
import type { Tables } from "@/lib/database.types";

export const metadata: Metadata = { title: "Categorías · Admin" };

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
  const categories = await db((tx) => tx<(Tables<"business_categories"> & { businesses: number })[]>`
    select c.*, (select count(*) from public.businesses b where b.category_id = c.id) as businesses
    from public.business_categories c order by c.sort_order, c.name`);
  return <CategoriesManager categories={[...categories]} />;
}
