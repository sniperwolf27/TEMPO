import { requestTime } from "@/lib/clock";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { MyAppointmentCard } from "@/components/account/my-appointment-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getMyAppointments } from "@/lib/queries/account";

export const metadata: Metadata = { title: "My appointments" };

export default function MyAppointmentsPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <MyAppointmentsPageContent />
    </Suspense>
  );
}

async function MyAppointmentsPageContent() {
  await requireUser("/account/appointments");
  const upcoming = await getMyAppointments("upcoming", 100);
  const now = requestTime();
  return (
    <>
      <PageHeader
        title="My appointments"
        description="Upcoming bookings. Reschedule or cancel within each business's policy."
      />
      {upcoming.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
          <EmptyState
            icon={CalendarDays}
            title="No upcoming appointments"
            description="When you book something it will show up here."
            action={
              <Button asChild>
                <Link href="/businesses">Find a business</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-3">
          {upcoming.map((a) => (
            <MyAppointmentCard key={a.id} appointment={a} nowMs={now} />
          ))}
        </div>
      )}
    </>
  );
}
