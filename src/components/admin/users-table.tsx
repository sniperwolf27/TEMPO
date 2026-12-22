"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { updateUser } from "@/actions/admin";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export type AdminUser = {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: "customer" | "business_owner" | "admin";
  is_active: boolean;
  created_at: string;
  timezone: string;
  businesses: { name: string; role: string }[];
};

const MEMBER_ROLE: Record<string, string> = { owner: "dueño", manager: "encargado", staff: "personal" };
const ROLE_LABEL = { customer: "Cliente", business_owner: "Dueño de negocio", admin: "Administrador" } as const;
const ROLE_TONE = { customer: "neutral", business_owner: "primary", admin: "info" } as const;

export function UsersTable({ rows, currentUserId, focusId }: { rows: AdminUser[]; currentUserId: string; focusId: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [editingId, setEditingId] = useState<string | null>(focusId);
  const editing = rows.find((r) => r.id === editingId) ?? null;
  const close = () => {
    setEditingId(null);
    if (params.get("id")) {
      const next = new URLSearchParams(params.toString());
      next.delete("id");
      router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
    }
  };
  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
        <table className="w-full text-callout">
          <thead className="hidden bg-surface-sunken text-left text-footnote text-muted-foreground md:table-header-group">
            <tr>
              <th className="px-5 py-3 font-medium">Usuario</th>
              <th className="hidden px-3 py-3 font-medium md:table-cell">Rol</th>
              <th className="hidden px-3 py-3 font-medium lg:table-cell">Negocios</th>
              <th className="hidden px-3 py-3 font-medium md:table-cell">Alta</th>
              <th className="hidden px-5 py-3 font-medium md:table-cell">Estado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr
                key={u.id}
                tabIndex={0}
                onClick={() => setEditingId(u.id)}
                onKeyDown={(e) => e.key === "Enter" && setEditingId(u.id)}
                className="cursor-pointer border-t border-border-subtle first:border-t-0 transition-colors hover:bg-fill/30 focus-visible:bg-fill/40 focus-visible:outline-none md:first:border-t"
              >
                <td className="w-full max-w-0 px-5 py-3 md:w-auto md:max-w-none">
                  <div className="flex items-center gap-3">
                    <Avatar name={u.full_name || u.email} src={u.avatar_url} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{u.full_name || "—"}{u.id === currentUserId && <span className="ml-1.5 text-footnote text-muted-foreground">(tú)</span>}</div>
                      <div className="truncate text-footnote text-muted-foreground md:max-w-[240px]">{u.email}</div>
                      {/* Phones: role and status sit under the email instead of in their own columns. */}
                      <div className="mt-1.5 flex flex-wrap gap-1.5 md:hidden">
                        <Badge tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge>
                        {!u.is_active && <Badge tone="destructive" dot>Desactivado</Badge>}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="hidden px-3 py-3 md:table-cell"><Badge tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge></td>
                <td className="hidden max-w-[240px] truncate px-3 py-3 text-subhead lg:table-cell">{u.businesses.map((b) => b.name).join(", ") || <span className="text-muted-foreground">—</span>}</td>
                <td className="hidden px-3 py-3 whitespace-nowrap md:table-cell">{new Date(u.created_at).toLocaleDateString("es-MX", { month: "short", day: "numeric", year: "numeric" })}</td>
                <td className="hidden px-5 py-3 md:table-cell">{u.is_active ? <Badge tone="success" dot>Activo</Badge> : <Badge tone="destructive" dot>Desactivado</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <UserDialog key={editing.id} user={editing} isSelf={editing.id === currentUserId} onClose={close} />}
    </>
  );
}

function UserDialog({ user, isSelf, onClose }: { user: AdminUser; isSelf: boolean; onClose: () => void }) {
  const [role, setRole] = useState(user.role);
  const [active, setActive] = useState(user.is_active);
  const [pending, start] = useTransition();
  const dirty = role !== user.role || active !== user.is_active;
  const save = () =>
    start(async () => {
      const r = await updateUser({ userId: user.id, role, isActive: active });
      if (r.ok) {
        toast.success(r.message);
        onClose();
      } else toast.error(r.error);
    });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mb-2 flex items-center gap-3">
            <Avatar name={user.full_name || user.email} src={user.avatar_url} size="lg" />
            <div className="min-w-0">
              <DialogTitle className="truncate">{user.full_name || user.email}</DialogTitle>
              <DialogDescription className="truncate">{user.email}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="grid gap-5">
          {user.businesses.length > 0 && (
            <div className="text-subhead">
              <div className="mb-1 font-medium">Negocios</div>
              <ul className="grid gap-1 text-secondary-foreground">
                {user.businesses.map((b) => <li key={b.name}>{b.name} <span className="text-muted-foreground">· {MEMBER_ROLE[b.role] ?? b.role}</span></li>)}
              </ul>
            </div>
          )}
          <Field label="Rol en la plataforma" htmlFor="user-role" description={isSelf ? "No puedes cambiar tu propio rol." : "Los administradores pueden gestionar todos los negocios y usuarios."}>
            <NativeSelect id="user-role" value={role} disabled={isSelf} onChange={(e) => setRole(e.target.value as AdminUser["role"])}>
              <option value="customer">Cliente</option>
              <option value="business_owner">Dueño de negocio</option>
              <option value="admin">Administrador</option>
            </NativeSelect>
          </Field>
          <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
            <span>
              <span className="block text-callout font-medium">Cuenta activa</span>
              <span className="block text-footnote text-muted-foreground">Los usuarios desactivados pierden la sesión y no pueden usar Tempo.</span>
            </span>
            <Switch checked={active} disabled={isSelf} onCheckedChange={setActive} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} loading={pending} disabled={!dirty} variant={!active && user.is_active ? "destructive" : "primary"}>
            {!active && user.is_active ? "Desactivar usuario" : "Guardar cambios"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
