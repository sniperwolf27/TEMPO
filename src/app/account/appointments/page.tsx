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

export const metadata: Metadata = { title: "Mis citas" };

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
        title="Mis citas"
        description="Tus próximas reservas. Cámbialas o cancélalas según la política de cada negocio."
      />
      {upcoming.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
          <EmptyState
            icon={CalendarDays}
            title="No tienes citas próximas"
            description="Cuando reserves algo, aparecerá aquí."
            action={
              <Button asChild>
                <Link href="/businesses">Buscar un negocio</Link>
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
