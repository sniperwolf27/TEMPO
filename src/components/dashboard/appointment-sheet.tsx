"use client";

import { useKeyedRequest } from "@/hooks/use-keyed-request";
import { useState } from "react";
import Link from "next/link";
import { Clock, Mail, MessageSquareText, Phone, Scissors, UserRound } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { APPOINTMENT_STATUS, type AppointmentStatus } from "@/lib/constants";
import { capitalize, formatDuration, formatInZone, formatMoney, timeAgo } from "@/lib/format";
import type { StaffAppointment } from "@/lib/queries/business";
import { createClient } from "@/lib/supabase/client";
import { StaffRescheduleDialog, type TeamOption } from "./staff-reschedule-dialog";
import { StatusActionBar } from "./status-actions";

type History = { id: number; from_status: AppointmentStatus | null; to_status: AppointmentStatus; note: string | null; created_at: string; actor: { full_name: string } | null };

export function AppointmentSheet({
  appointment,
  onOpenChange,
  timezone,
  businessId,
  team,
  nowMs,
}: {
  appointment: StaffAppointment | null;
  onOpenChange: (open: boolean) => void;
  timezone: string;
  businessId: string;
  team: TeamOption[];
  nowMs: number;
}) {
  const [rescheduling, setRescheduling] = useState(false);
  const id = appointment?.id;
  const status = appointment?.status;

  const historyRequest = useKeyedRequest(id ? `${id}|${status}` : null, async () => {
    const { data, error } = await createClient()
      .from("appointment_status_history")
      .select("id, from_status, to_status, note, created_at, actor:profiles(full_name)")
      .eq("appointment_id", id!)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as unknown as History[];
  });
  const history = historyRequest.error ? [] : (historyRequest.data ?? null);

  const a = appointment;
  const minutes = a ? Math.round((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000) : 0;

  return (
    <>
      <Sheet open={!!a} onOpenChange={onOpenChange}>
        <SheetContent aria-describedby={undefined}>
          {a && (
            <>
              <SheetHeader>
                <div className="mb-1"><StatusBadge status={a.status} /></div>
                <SheetTitle>{a.customer?.full_name ?? "Cliente"}</SheetTitle>
                <SheetDescription>
                  {capitalize(formatInZone(a.starts_at, timezone, "EEEE d 'de' MMMM"))} · {formatInZone(a.starts_at, timezone, "h:mm")}–{formatInZone(a.ends_at, timezone, "h:mm a")}
                </SheetDescription>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto px-6 py-5">
                <dl className="grid gap-3.5 text-callout">
                  <Row icon={Scissors} label="Servicio">
                    {a.service_name} · {formatMoney(a.price_cents, a.currency)}
                  </Row>
                  <Row icon={Clock} label="Duración">{formatDuration(minutes)}</Row>
                  <Row icon={UserRound} label="Con">
                    <span className="inline-flex items-center gap-2">
                      {a.employee && <Avatar name={a.employee.full_name} src={a.employee.avatar_url} color={a.employee.color} size="xs" />}
                      {a.employee?.full_name ?? "—"}
                    </span>
                  </Row>
                  {a.customer?.phone && (
                    <Row icon={Phone} label="Teléfono">
                      <a className="text-primary hover:underline" href={`tel:${a.customer.phone}`}>{a.customer.phone}</a>
                    </Row>
                  )}
                  {a.customer?.email && (
                    <Row icon={Mail} label="Correo">
                      <a className="break-all text-primary hover:underline" href={`mailto:${a.customer.email}`}>{a.customer.email}</a>
                    </Row>
                  )}
                </dl>
                {a.customer_notes && (
                  <div className="mt-5 rounded-xl bg-fill/50 px-4 py-3">
                    <div className="mb-1 flex items-center gap-1.5 text-footnote font-medium text-muted-foreground">
                      <MessageSquareText className="size-3.5" /> Nota de la reserva
                    </div>
                    <p className="text-callout whitespace-pre-line">{a.customer_notes}</p>
                  </div>
                )}
                {a.status === "cancelled" && a.cancellation_reason && (
                  <div className="mt-4 rounded-xl bg-destructive-tint px-4 py-3 text-callout">
                    <span className="font-medium">Motivo de cancelación:</span> {a.cancellation_reason}
                  </div>
                )}
                <div className="mt-6">
                  <StatusActionBar
                    id={a.id}
                    status={a.status}
                    startsAt={a.starts_at}
                    nowMs={nowMs}
                    onReschedule={() => setRescheduling(true)}
                  />
                </div>
                {a.customer && (
                  <Link href={`/dashboard/customers?id=${a.customer.id}`} className="mt-4 inline-block text-subhead text-primary hover:underline">
                    Ver historial del cliente →
                  </Link>
                )}
                <h3 className="mt-8 mb-3 text-subhead font-semibold">Actividad</h3>
                {history === null ? (
                  <div className="grid gap-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
                ) : history.length === 0 ? (
                  <p className="text-subhead text-muted-foreground">No hay actividad registrada.</p>
                ) : (
                  <ol className="relative grid gap-4 border-l border-border-subtle pl-4">
                    {history.map((h) => (
                      <li key={h.id} className="relative">
                        <span className={`absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-4 ring-surface ${APPOINTMENT_STATUS[h.to_status].dot}`} />
                        <div className="text-subhead">
                          {h.from_status ? (
                            <>Marcada como <span className="font-medium">{APPOINTMENT_STATUS[h.to_status].label.toLowerCase()}</span></>
                          ) : (
                            <>Reservada como <span className="font-medium">{APPOINTMENT_STATUS[h.to_status].label.toLowerCase()}</span></>
                          )}
                          {h.actor && <span className="text-muted-foreground"> por {h.actor.full_name}</span>}
                        </div>
                        {h.note && <div className="text-footnote text-secondary-foreground">{h.note}</div>}
                        <div className="text-footnote text-muted-foreground">{timeAgo(h.created_at)}</div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      {a && rescheduling && (
        <StaffRescheduleDialog
          open={rescheduling}
          onOpenChange={setRescheduling}
          appointment={a}
          team={team}
          timezone={timezone}
          businessId={businessId}
        />
      )}
    </>
  );
}

function Row({ icon: Icon, label, children }: { icon: React.ComponentType<{ className?: string }>; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <dt className="sr-only">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
