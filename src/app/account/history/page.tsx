import { requestTime } from "@/lib/clock";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Suspense } from "react";
import type { Metadata } from "next";
import { History } from "lucide-react";
import { MyAppointmentCard } from "@/components/account/my-appointment-card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import { requireUser } from "@/lib/auth";
import { getMyAppointments } from "@/lib/queries/account";

export const metadata: Metadata = { title: "Appointment history" };

const FILTERS = ["all", "completed", "cancelled", "no_show"] as const;

export default function HistoryPage(props: PageProps<"/account/history">) {
  return (
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <HistoryPageContent {...props} />
    </Suspense>
  );
}

async function HistoryPageContent({
  searchParams,
}: PageProps<"/account/history">) {
  await requireUser("/account/history");
  const sp = await searchParams;
  const filter = FILTERS.find((f) => f === sp.status) ?? "all";
  const past = await getMyAppointments("past", 300);
  const now = requestTime();
  const items = past.filter((a) => filter === "all" || a.status === filter);
  return (
    <>
      <PageHeader
        title="History"
        description="Your past and cancelled appointments."
      />
      <Segmented
        className="mb-6"
        value={filter}
        ariaLabel="Filter history"
        options={[
          { value: "all", label: "All", href: "/account/history" },
          {
            value: "completed",
            label: "Completed",
            href: "/account/history?status=completed",
          },
          {
            value: "cancelled",
            label: "Cancelled",
            href: "/account/history?status=cancelled",
          },
          {
            value: "no_show",
            label: "Missed",
            href: "/account/history?status=no_show",
          },
        ]}
      />
      {items.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
          <EmptyState
            icon={History}
            title="Nothing here yet"
            description="Past appointments will appear here after your visits."
          />
        </div>
      ) : (
        <div className="grid gap-3">
          {items.map((a) => (
            <MyAppointmentCard key={a.id} appointment={a} nowMs={now} />
          ))}
        </div>
      )}
    </>
  );
}
