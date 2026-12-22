import { asSystem } from "@/lib/db";
import { env } from "@/lib/env";
import { buildCalendar } from "@/lib/ics";

/**
 * Private calendar feed for Google Calendar, Apple Calendar or Outlook
 * ("subscribe from URL"). The token is created in Ajustes → Calendario and
 * only its hash is stored; resetting it invalidates the old URL.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/calendar/[token]">) {
  const { token: raw } = await params;
  const token = raw.replace(/\.ics$/, "");
  if (!/^[0-9a-f]{48}$/.test(token)) return new Response("No encontrado", { status: 404 });

  const data = await asSystem(async (tx) => {
    const [feed] = await tx<{ business_id: string; name: string; address: string }[]>`
      select f.business_id, b.name,
             concat_ws(', ', nullif(b.address_line, ''), nullif(b.city, ''), nullif(b.region, '')) as address
      from public.calendar_feeds f
      join public.businesses b on b.id = f.business_id
      join public.business_members m on m.business_id = f.business_id and m.user_id = f.user_id
      where f.token_hash = public._token_hash(${token})`;
    if (!feed) return null;
    const rows = await tx<{ id: string; starts_at: string; ends_at: string; service_name: string; status: string; customer_name: string;
                           customer_phone: string | null; customer_notes: string; employee_name: string | null; updated_at: string }[]>`
      select a.id, a.starts_at, a.ends_at, a.service_name, a.status, c.full_name as customer_name, c.phone as customer_phone,
             a.customer_notes, e.full_name as employee_name, a.updated_at
      from public.appointments a
      join public.customers c on c.id = a.customer_id
      left join public.employees e on e.id = a.employee_id
      where a.business_id = ${feed.business_id}
        and a.status in ('pending', 'confirmed', 'completed')
        and a.starts_at > now() - interval '30 days' and a.starts_at < now() + interval '180 days'
      order by a.starts_at`;
    return { feed, rows };
  });
  if (!data) return new Response("No encontrado", { status: 404 });

  const ics = buildCalendar(
    data.rows.map((a) => ({
      uid: a.id,
      title: `${a.status === "pending" ? "[Por confirmar] " : ""}${a.service_name} · ${a.customer_name}`,
      start: a.starts_at,
      end: a.ends_at,
      location: data.feed.address || undefined,
      sequence: Math.floor(new Date(a.updated_at).getTime() / 1000) % 2_000_000_000,
      description: [
        a.employee_name && `Profesional: ${a.employee_name}`,
        a.customer_phone && `Teléfono: ${a.customer_phone}`,
        a.customer_notes && `Nota: ${a.customer_notes}`,
        `${env.siteUrl}/dashboard/appointments?id=${a.id}`,
      ]
        .filter(Boolean)
        .join("\n"),
    })),
    `${data.feed.name} — Citas`,
  );
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
