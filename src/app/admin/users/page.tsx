import type { Metadata } from "next";
import { Suspense } from "react";
import { Users } from "lucide-react";
import { UsersTable, type AdminUser } from "@/components/admin/users-table";
import { SearchFilter, SelectFilter } from "@/components/dashboard/url-filters";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { db, requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Usuarios · Admin" };
const PAGE_SIZE = 30;

export default function AdminUsersPage(props: PageProps<"/admin/users">) {
  return (
    <div className="animate-fade-in">
      <PageHeader title="Usuarios" description="Todas las personas con cuenta en Tempo." />
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <UsersList {...props} />
      </Suspense>
    </div>
  );
}

async function UsersList({ searchParams }: PageProps<"/admin/users">) {
  const sp = await searchParams;
  const me = await requireAdmin();
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const q = one("q")?.trim().slice(0, 80);
  const pattern = q ? `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
  const role = one("role");
  const status = one("status");
  const page = Math.max(1, Number(one("page")) || 1);
  const focusId = one("id") ?? null;
  const roleFilter = role === "customer" || role === "business_owner" || role === "admin" ? role : null;
  const activeFilter = status === "active" ? true : status === "inactive" ? false : null;
  const USER_COLUMNS = `
    p.id, p.email, p.full_name, p.avatar_url, p.role, p.is_active, p.created_at, p.timezone,
    coalesce((select json_agg(json_build_object('name', b.name, 'role', m.role) order by b.name)
                from public.business_members m join public.businesses b on b.id = m.business_id
               where m.user_id = p.id), '[]') as businesses`;
  const { rows, count } = await db(async (tx) => {
    const where = tx`
      (${pattern}::text is null or p.full_name ilike ${pattern} or p.email ilike ${pattern})
      and (${roleFilter}::public.platform_role is null or p.role = ${roleFilter}::public.platform_role)
      and (${activeFilter}::boolean is null or p.is_active = ${activeFilter}::boolean)`;
    const list = await tx<AdminUser[]>`
      select ${tx.unsafe(USER_COLUMNS)} from public.profiles p
      where ${where}
      order by p.created_at desc
      limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`;
    const [{ total }] = await tx<{ total: number }[]>`select count(*) as total from public.profiles p where ${where}`;
    const rows = [...list];
    if (focusId && /^[0-9a-f-]{36}$/i.test(focusId) && !rows.some((r) => r.id === focusId)) {
      const [one] = await tx<AdminUser[]>`select ${tx.unsafe(USER_COLUMNS)} from public.profiles p where p.id = ${focusId}`;
      if (one) rows.unshift(one);
    }
    return { rows, count: total };
  });

  return (
    <>
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto]">
        <SearchFilter placeholder="Busca por nombre o correo" />
        <SelectFilter param="role" label="Rol" allLabel="Todos los roles" options={[{ value: "customer", label: "Clientes" }, { value: "business_owner", label: "Dueños de negocio" }, { value: "admin", label: "Administradores" }]} />
        <SelectFilter param="status" label="Estado" allLabel="Cualquier estado" options={[{ value: "active", label: "Activos" }, { value: "inactive", label: "Desactivados" }]} />
      </div>
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
          <EmptyState icon={Users} title="No se encontraron usuarios" description="Prueba con otra búsqueda o filtro." />
        </div>
      ) : (
        <UsersTable key={focusId ?? "list"} rows={rows} currentUserId={me.id} focusId={focusId} />
      )}
      <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/admin/users" params={sp} />
    </>
  );
}
