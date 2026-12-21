import type { Metadata } from "next";
import { Suspense } from "react";
import { Users } from "lucide-react";
import { UsersTable, type AdminUser } from "@/components/admin/users-table";
import { SearchFilter, SelectFilter } from "@/components/dashboard/url-filters";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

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
  const q = one("q")?.trim().slice(0, 80).replace(/[%,()]/g, " ");
  const role = one("role");
  const status = one("status");
  const page = Math.max(1, Number(one("page")) || 1);
  const focusId = one("id") ?? null;
  const supabase = await createClient();
  let query = supabase
    .from("profiles")
    .select("id, email, full_name, avatar_url, role, is_active, created_at, timezone, business_members(role, business:businesses(name))", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`);
  if (role === "customer" || role === "business_owner" || role === "admin") query = query.eq("role", role);
  if (status === "active") query = query.eq("is_active", true);
  if (status === "inactive") query = query.eq("is_active", false);
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  const rows: AdminUser[] = (data ?? []).map(({ business_members, ...u }) => ({
    ...u,
    businesses: (business_members as unknown as { role: string; business: { name: string } | null }[])
      .filter((m) => m.business)
      .map((m) => ({ name: m.business!.name, role: m.role })),
  }));
  let focused = rows.find((r) => r.id === focusId);
  if (focusId && !focused) {
    const { data: f } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url, role, is_active, created_at, timezone, business_members(role, business:businesses(name))")
      .eq("id", focusId)
      .maybeSingle();
    if (f) {
      const { business_members, ...u } = f;
      focused = { ...u, businesses: (business_members as unknown as { role: string; business: { name: string } }[]).map((m) => ({ name: m.business.name, role: m.role })) };
      rows.unshift(focused);
    }
  }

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
