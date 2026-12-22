import { Suspense } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { BusinessSwitcher } from "@/components/dashboard/business-switcher";
import { Skeleton } from "@/components/ui/skeleton";
import { requireBusiness } from "@/lib/auth";

export default function BusinessDashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  return (
    <DashboardShell
      area="business"
      sidebarTop={
        <Suspense fallback={<Skeleton className="h-[52px] rounded-xl" />}>
          <Switcher />
        </Suspense>
      }
    >
      {children}
    </DashboardShell>
  );
}

async function Switcher() {
  const ctx = await requireBusiness();
  const items = ctx.memberships.map((m) => ({ ...m.business, role: m.role }));
  const current = items.find((i) => i.id === ctx.business.id)!;
  return <BusinessSwitcher current={current} items={items} />;
}
