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
import { db, requireBusiness } from "@/lib/auth";
import {
  APPOINTMENT_STATUS,
  APPOINTMENT_STATUSES,
  type AppointmentStatus,
} from "@/lib/constants";
import { format, startOfLocalDay, todayInZone } from "@/lib/format";
import {
  getStaffEmployees,
  getStaffServices,
  STAFF_APPOINTMENT_COLUMNS,
  type StaffAppointment,
} from "@/lib/queries/business";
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

  const isId = (v?: string) => !!v && /^[0-9a-f-]{36}$/i.test(v);
  const today = todayInZone(tz);
  const dayStart = startOfLocalDay(today, tz).toISOString();
  const dayEnd = startOfLocalDay(format(addDays(parseISO(today), 1), "yyyy-MM-dd"), tz).toISOString();
  const pattern = q ? `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;

  const [{ rows, count, focused }, services, team] = await Promise.all([
    db(async (tx) => {
      const where = tx`
        a.business_id = ${business.id}
        ${when === "upcoming" ? tx`and a.ends_at >= ${now}` : tx``}
        ${when === "past" ? tx`and a.ends_at < ${now}` : tx``}
        ${when === "today" ? tx`and a.starts_at >= ${dayStart} and a.starts_at < ${dayEnd}` : tx``}
        ${status ? tx`and a.status = ${status}::public.appointment_status` : tx``}
        ${isId(employee) ? tx`and a.employee_id = ${employee!}` : tx``}
        ${pattern
          ? tx`and exists (select 1 from public.customers c where c.id = a.customer_id
                 and (c.full_name ilike ${pattern} or c.email ilike ${pattern} or c.phone ilike ${pattern}))`
          : tx``}`;
      const order = when === "upcoming" || when === "today" ? tx`a.starts_at asc` : tx`a.starts_at desc`;
      const list = await tx<StaffAppointment[]>`
        select ${tx.unsafe(STAFF_APPOINTMENT_COLUMNS)} from public.appointments a
        where ${where}
        order by ${order}
        limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`;
      const [{ total }] = await tx<{ total: number }[]>`select count(*) as total from public.appointments a where ${where}`;
      const [one] = isId(focusId)
        ? await tx<StaffAppointment[]>`
            select ${tx.unsafe(STAFF_APPOINTMENT_COLUMNS)} from public.appointments a
            where a.id = ${focusId!} and a.business_id = ${business.id}`
        : [];
      return { rows: [...list], count: total, focused: one ?? null };
    }),
    getStaffServices(business.id),
    getStaffEmployees(business.id),
  ]);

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
