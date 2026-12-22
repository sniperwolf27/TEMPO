import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { timeAgo } from "@/lib/format";

export type EmailLogRow = {
  id: number;
  kind: string;
  created_at: string;
  sent_at: string | null;
  attempts: number;
  last_error: string | null;
  business_name: string | null;
  customer_name: string | null;
  customer_email: string | null;
};

const KIND: Record<string, string> = {
  customer_booked: "Confirmación de reserva al cliente",
  customer_confirmed: "Cita confirmada (al cliente)",
  customer_cancelled: "Cancelación (al cliente)",
  customer_rescheduled: "Cambio de hora (al cliente)",
  customer_reminder: "Recordatorio (al cliente)",
  customer_review: "Petición de opinión (al cliente)",
  business_new: "Nueva reserva (al negocio)",
  business_cancelled: "Cancelación del cliente (al negocio)",
  business_rescheduled: "Cambio del cliente (al negocio)",
};

function status(r: EmailLogRow) {
  if (r.sent_at && !r.last_error) return { tone: "bg-success-solid", text: "Enviado" };
  if (r.sent_at && r.last_error?.startsWith("omitido")) {
    const why =
      r.last_error === "omitido"
        ? r.kind.startsWith("customer_")
          ? "omitido: el cliente no dejó correo o la cita ya no aplica"
          : "omitido: avisos desactivados o sin dueño/gerente"
        : r.last_error;
    return { tone: "bg-border", text: why };
  }
  if (r.attempts >= 5) return { tone: "bg-destructive-solid", text: `Falló definitivamente: ${r.last_error}` };
  if (r.last_error) return { tone: "bg-warning-solid", text: `Error, se reintentará: ${r.last_error}` };
  return { tone: "bg-warning-solid", text: "Pendiente de envío" };
}

/** Last emails the outbox handled, so the admin can see why one did not arrive. */
export function EmailLog({ rows }: { rows: EmailLogRow[] }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Últimos correos de citas</CardTitle>
          <CardDescription>Si un correo no llega, aquí ves si se envió y, si falló, el motivo que dio el proveedor.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-callout text-muted-foreground">Todavía no hay correos de citas. Haz una reserva de prueba.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {rows.map((r) => {
              const s = status(r);
              return (
                <li key={r.id} className="flex items-start gap-3 py-3">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${s.tone}`} aria-hidden />
                  <div className="min-w-0">
                    <div className="text-callout font-medium">{KIND[r.kind] ?? r.kind}</div>
                    <div className="text-footnote text-muted-foreground">
                      {[r.business_name, r.customer_name, r.kind.startsWith("customer_") ? r.customer_email ?? "sin correo" : null]
                        .filter(Boolean)
                        .join(" · ")}{" "}
                      · {timeAgo(r.created_at)}
                    </div>
                    <div className="text-footnote break-words text-secondary-foreground">{s.text}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
