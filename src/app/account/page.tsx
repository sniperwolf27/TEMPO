import { requestTime } from "@/lib/clock";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck2,
  CalendarDays,
  Search,
  Store,
} from "lucide-react";
import { MyAppointmentCard } from "@/components/account/my-appointment-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { requireUser } from "@/lib/auth";
import { getMyAppointments } from "@/lib/queries/account";

export const metadata: Metadata = { title: "Mi cuenta" };

export default function AccountOverviewPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="dashboard" />}>
      <AccountOverviewPageContent />
    </Suspense>
  );
}

async function AccountOverviewPageContent() {
  const profile = await requireUser("/account");
  const [upcoming, all] = await Promise.all([
    getMyAppointments("upcoming", 50),
    getMyAppointments("all", 500),
  ]);
  const now = requestTime();
  const completed = all.filter((a) => a.status === "completed");
  const businesses = new Set(completed.map((a) => a.business_id)).size;
  const firstName = (profile.full_name || "").split(" ")[0];
  const hour = Number(
    new Intl.DateTimeFormat("es-MX", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: profile.timezone,
    }).format(now),
  );
  const greeting =
    hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";

  return (
    <>
      <PageHeader
        title={firstName ? `${greeting}, ${firstName}` : greeting}
        description={
          upcoming.length
            ? `Tienes ${upcoming.length} ${upcoming.length === 1 ? "cita próxima" : "citas próximas"}.`
            : "No tienes citas próximas."
        }
        actions={
          <Button asChild>
            <Link href="/businesses">
              <Search /> Reservar algo nuevo
            </Link>
          </Button>
        }
      />
      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard
          label="Próximas"
          value={upcoming.length}
          icon={CalendarDays}
        />
        <StatCard
          label="Visitas completadas"
          value={completed.length}
          icon={CalendarCheck2}
        />
        <StatCard
          label="Negocios visitados"
          value={businesses}
          icon={Store}
          className="col-span-2 lg:col-span-1"
        />
      </div>
      <section aria-labelledby="next-up">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="next-up" className="text-title-3">
            Próximamente
          </h2>
          {upcoming.length > 3 && (
            <Button asChild variant="ghost" size="sm">
              <Link href="/account/appointments">
                Ver todas <ArrowRight />
              </Link>
            </Button>
          )}
        </div>
        {upcoming.length === 0 ? (
          <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
            <EmptyState
              icon={CalendarDays}
              title="Aún no tienes reservas"
              description="Encuentra una barbería, clínica, spa o entrenador y reserva a la hora que te convenga."
              action={
                <Button asChild>
                  <Link href="/businesses">Explorar negocios</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <div className="grid gap-3">
            {upcoming.slice(0, 3).map((a) => (
              <MyAppointmentCard key={a.id} appointment={a} nowMs={now} />
            ))}
          </div>
        )}
      </section>
      {completed.length > 0 && (
        <section aria-labelledby="recent" className="mt-10">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="recent" className="text-title-3">
              Visitas recientes
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link href="/account/history">
                Historial <ArrowRight />
              </Link>
            </Button>
          </div>
          <div className="grid gap-3">
            {completed.slice(0, 2).map((a) => (
              <MyAppointmentCard key={a.id} appointment={a} nowMs={now} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
