import { requestTime } from "@/lib/clock";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { ClipboardList } from "lucide-react";
import { AppointmentsTable } from "@/components/dashboard/appointments-table";
import { NewAppointmentDialog } from "@/components/dashboard/new-appointment-dialog";
import { SearchFilter, SelectFilter } from "@/components/dashboard/url-filters";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Segmented } from "@/components/ui/segmented";
import { requireBusiness } from "@/lib/auth";
import {
  APPOINTMENT_STATUS,
  APPOINTMENT_STATUSES,
  type AppointmentStatus,
} from "@/lib/constants";
import { format, startOfLocalDay, todayInZone } from "@/lib/format";
import {
  getStaffEmployees,
  getStaffServices,
  STAFF_APPOINTMENT_SELECT,
  type StaffAppointment,
} from "@/lib/queries/business";
import { createClient } from "@/lib/supabase/server";
import { addDays, parseISO } from "date-fns";

export const metadata: Metadata = { title: "Citas" };

const PAGE_SIZE = 25;
const WHEN = ["upcoming", "today", "past", "all"] as const;
type When = (typeof WHEN)[number];

export default function AppointmentsPage({
  searchParams,
}: PageProps<"/dashboard/appointments">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AppointmentsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AppointmentsContent({
  searchParams,
}: Pick<PageProps<"/dashboard/appointments">, "searchParams">) {
  const sp = await searchParams;
  const one = (k: string) =>
    typeof sp[k] === "string" ? (sp[k] as string) : undefined;
  const { business, isManager } = await requireBusiness();
  const tz = business.timezone;
  const supabase = await createClient();
  const nowMs = requestTime();
  const now = new Date(nowMs).toISOString();

  const when: When = (WHEN as readonly string[]).includes(one("when") ?? "")
    ? (one("when") as When)
    : "upcoming";
  const status = APPOINTMENT_STATUSES.includes(
    one("status") as AppointmentStatus,
  )
    ? (one("status") as AppointmentStatus)
    : undefined;
  const employee = one("employee");
  const q = one("q")
    ?.trim()
    .slice(0, 80)
    .replace(/[%,()]/g, " ");
  const page = Math.max(1, Number(one("page")) || 1);
  const focusId = one("id");

  const select = q
    ? STAFF_APPOINTMENT_SELECT.replace(
        "customer:customers(",
        "customer:customers!inner(",
      )
    : STAFF_APPOINTMENT_SELECT;
  let query = supabase
    .from("appointments")
    .select(select, { count: "exact" })
    .eq("business_id", business.id);
  if (when === "upcoming")
    query = query.gte("ends_at", now).order("starts_at", { ascending: true });
  else if (when === "past")
    query = query.lt("ends_at", now).order("starts_at", { ascending: false });
  else if (when === "today") {
    const today = todayInZone(tz);
    query = query
      .gte("starts_at", startOfLocalDay(today, tz).toISOString())
      .lt(
        "starts_at",
        startOfLocalDay(
          format(addDays(parseISO(today), 1), "yyyy-MM-dd"),
          tz,
        ).toISOString(),
      )
      .order("starts_at", { ascending: true });
  } else query = query.order("starts_at", { ascending: false });
  if (status) query = query.eq("status", status);
  if (employee && /^[0-9a-f-]{36}$/i.test(employee))
    query = query.eq("employee_id", employee);
  if (q)
    query = query.or(
      `full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`,
      { referencedTable: "customers" },
    );
  query = query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const [{ data, count, error }, services, team, focusedResult] =
    await Promise.all([
      query,
      getStaffServices(business.id),
      getStaffEmployees(business.id),
      focusId && /^[0-9a-f-]{36}$/i.test(focusId)
        ? supabase
            .from("appointments")
            .select(STAFF_APPOINTMENT_SELECT)
            .eq("id", focusId)
            .eq("business_id", business.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as StaffAppointment[];
  const focused = (focusedResult.data ??
    null) as unknown as StaffAppointment | null;

  const tabHref = (w: When) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp))
      if (typeof v === "string" && v && !["when", "page", "id"].includes(k))
        p.set(k, v);
    p.set("when", w);
    return `/dashboard/appointments?${p}`;
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Citas"
        description="Todas las reservas de tu negocio, con su estado al momento."
        actions={
          <NewAppointmentDialog
            businessId={business.id}
            timezone={tz}
            currency={business.currency}
            services={services}
            team={team}
            canCreateCustomers={isManager}
          />
        }
      />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Segmented
          ariaLabel="Periodo"
          value={when}
          className="self-start"
          options={[
            { value: "upcoming", label: "Próximas", href: tabHref("upcoming") },
            { value: "today", label: "Hoy", href: tabHref("today") },
            { value: "past", label: "Pasadas", href: tabHref("past") },
            { value: "all", label: "Todas", href: tabHref("all") },
          ]}
        />
        <div className="grid grid-cols-1 flex-1 gap-3 sm:grid-cols-[1fr_auto_auto]">
          <SearchFilter placeholder="Busca por nombre, correo o teléfono del cliente" />
          <SelectFilter
            param="status"
            label="Estado"
            allLabel="Todos los estados"
            options={APPOINTMENT_STATUSES.map((s) => ({
              value: s,
              label: APPOINTMENT_STATUS[s].label,
            }))}
          />
          <SelectFilter
            param="employee"
            label="Miembro del equipo"
            allLabel="Todo el equipo"
            options={team.map((t) => ({ value: t.id, label: t.full_name }))}
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
          <EmptyState
            icon={ClipboardList}
            title={
              q || status || employee
                ? "No hay citas que coincidan"
                : when === "upcoming"
                  ? "No hay citas próximas"
                  : "Aún no hay citas aquí"
            }
            description={
              q || status || employee
                ? "Prueba con otra búsqueda o quita los filtros."
                : "Las nuevas reservas de tu página aparecen aquí automáticamente."
            }
          />
        </div>
      ) : (
        <AppointmentsTable
          key={focusId ?? "list"}
          rows={rows}
          focused={focused}
          timezone={tz}
          businessId={business.id}
          team={team}
          nowMs={nowMs}
        />
      )}
      {rows.length === 0 && focused && (
        <AppointmentsTable
          key={focusId}
          rows={[]}
          focused={focused}
          timezone={tz}
          businessId={business.id}
          team={team}
          nowMs={nowMs}
        />
      )}
      <Pagination
        page={page}
        pageSize={PAGE_SIZE}
        total={count ?? 0}
        basePath="/dashboard/appointments"
        params={sp}
      />
    </div>
  );
}
