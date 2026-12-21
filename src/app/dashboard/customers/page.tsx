import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomersManager } from "@/components/dashboard/customers-manager";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { requireBusiness } from "@/lib/auth";
import { getBusinessCustomers } from "@/lib/queries/business";

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage(props: PageProps<"/dashboard/customers">) {
  return (
    <div className="animate-fade-in">
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Customers {...props} />
      </Suspense>
    </div>
  );
}

async function Customers({ searchParams }: PageProps<"/dashboard/customers">) {
  const sp = await searchParams;
  const { business, isManager } = await requireBusiness();
  const customers = await getBusinessCustomers(business.id);
  const id = typeof sp.id === "string" ? sp.id : null;
  return (
    <CustomersManager
      key={id ?? "all"}
      businessId={business.id}
      timezone={business.timezone}
      currency={business.currency}
      customers={customers}
      canManage={isManager}
      initialId={id && customers.some((c) => c.id === id) ? id : null}
    />
  );
}
