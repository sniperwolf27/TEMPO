"use client";

import { useState, useTransition } from "react";
import { Copy, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { cancelInvitation, inviteMember, removeMember } from "@/actions/team";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";

export type TeamMember = { user_id: string; full_name: string; email: string; avatar_url: string | null; role: "owner" | "manager" | "staff" };
export type TeamInvitation = { id: string; email: string; role: "manager" | "staff"; expires_at: string };

const ROLE = { owner: "Dueño", manager: "Gerente", staff: "Equipo" } as const;

/** Who can sign in to this business's dashboard, and invitations to join. */
export function TeamAccess({
  businessId,
  currentUserId,
  members,
  invitations,
}: {
  businessId: string;
  currentUserId: string;
  members: TeamMember[];
  invitations: TeamInvitation[];
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"staff" | "manager">("staff");
  const [link, setLink] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const invite = () =>
    start(async () => {
      const result = await inviteMember(businessId, { email, role });
      if (result.ok) {
        toast.success(result.message);
        setEmail("");
        setLink(result.data?.link ?? null);
      } else toast.error(result.error);
    });

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Acceso al panel</CardTitle>
          <CardDescription>
            Invita a tu equipo para que vea y gestione las citas desde su móvil. Los gerentes también pueden cambiar servicios,
            horarios y ajustes.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-5">
        <form
          className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            invite();
          }}
        >
          <Input type="email" inputMode="email" placeholder="correo@ejemplo.com" aria-label="Correo de la persona" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <NativeSelect aria-label="Rol" value={role} onChange={(e) => setRole(e.target.value as "staff" | "manager")}>
            <option value="staff">Equipo</option>
            <option value="manager">Gerente</option>
          </NativeSelect>
          <Button type="submit" loading={pending} disabled={!email}>
            <UserPlus /> Invitar
          </Button>
        </form>
        {link && (
          <div className="flex items-center gap-2 rounded-xl bg-primary-tint p-3">
            <input readOnly value={link} aria-label="Enlace de invitación" onFocus={(e) => e.target.select()} className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-footnote" />
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                toast.success("Enlace copiado");
              }}
            >
              <Copy /> Copiar
            </Button>
          </div>
        )}

        <ul className="divide-y divide-border-subtle">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 py-3">
              <Avatar name={m.full_name || m.email} src={m.avatar_url} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-callout font-medium">
                  {m.full_name || m.email} {m.user_id === currentUserId && <span className="text-footnote text-muted-foreground">(tú)</span>}
                </div>
                <div className="truncate text-footnote text-muted-foreground">{m.email}</div>
              </div>
              <Badge tone={m.role === "owner" ? "primary" : "neutral"}>{ROLE[m.role]}</Badge>
              {m.role !== "owner" && m.user_id !== currentUserId && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Quitar acceso a ${m.full_name || m.email}`}
                  onClick={() =>
                    start(async () => {
                      const result = await removeMember(businessId, m.user_id);
                      if (result.ok) toast.success(result.message);
                      else toast.error(result.error);
                    })
                  }
                >
                  <X />
                </Button>
              )}
            </li>
          ))}
          {invitations.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-3">
              <div className="grid size-8 place-items-center rounded-full bg-fill text-muted-foreground">
                <UserPlus className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-callout">{i.email}</div>
                <div className="text-footnote text-muted-foreground">Invitación pendiente · {ROLE[i.role]}</div>
              </div>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Cancelar invitación a ${i.email}`}
                onClick={() =>
                  start(async () => {
                    const result = await cancelInvitation(businessId, i.id);
                    if (result.ok) toast.success(result.message);
                    else toast.error(result.error);
                  })
                }
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
