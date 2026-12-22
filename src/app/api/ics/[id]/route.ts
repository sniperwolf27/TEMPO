import { validCalendarSignature } from "@/lib/calendar-link";
import { asSystem } from "@/lib/db";
import { buildIcs } from "@/lib/ics";

/**
 * One appointment as an iCalendar file. Opening this URL on an iPhone shows
 * the "Add to Calendar" sheet (it must be a real URL with text/calendar, not a
 * download made in the browser); elsewhere it downloads a .ics file.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/ics/[id]">) {
  const { id } = await params;
  const signature = new URL(request.url).searchParams.get("s");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !validCalendarSignature(id, signature)) {
    return new Response("Enlace no válido", { status: 404 });
  }
  const [a] = await asSystem((tx) => tx<{ starts_at: string; ends_at: string; service_name: string; status: string; business_name: string;
                                         address: string; phone: string | null; employee_name: string | null; updated_at: string }[]>`
    select a.starts_at, a.ends_at, a.service_name, a.status, b.name as business_name, b.phone,
           concat_ws(', ', nullif(b.address_line, ''), nullif(b.city, ''), nullif(b.region, '')) as address,
           (select e.full_name from public.employees e where e.id = a.employee_id) as employee_name, a.updated_at
    from public.appointments a join public.businesses b on b.id = a.business_id
    where a.id = ${id}`);
  if (!a) return new Response("No encontrado", { status: 404 });

  const ics = buildIcs({
    uid: id,
    title: `${a.service_name} — ${a.business_name}`,
    start: a.starts_at,
    end: a.ends_at,
    location: a.address || undefined,
    description: [a.employee_name && `Con ${a.employee_name}`, a.phone && `Teléfono: ${a.phone}`].filter(Boolean).join("\n") || undefined,
    sequence: Math.floor(new Date(a.updated_at).getTime() / 1000) % 2_000_000_000,
    cancelled: a.status === "cancelled",
  });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="cita.ics"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
