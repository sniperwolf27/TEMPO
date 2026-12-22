import "server-only";
import { asSystem, type Tx } from "@/lib/db";
import { emailConfigured, sendEmail, type Email } from "@/lib/email";
import { renderEmail, type EmailBrand, type EmailContent, type EmailDetail } from "@/lib/email-layout";
import { env } from "@/lib/env";
import { capitalize, formatInZone, formatPrice, tzAbbreviation } from "@/lib/format";
import { buildIcs, googleCalendarUrl } from "@/lib/ics";

/**
 * Email outbox. A database trigger queues an `email_events` row for every
 * appointment change worth an email; this worker turns each into a message
 * (built from the appointment as it is now) and sends it, with retries.
 */

type EventKind =
  | "customer_booked"
  | "customer_confirmed"
  | "customer_cancelled"
  | "customer_rescheduled"
  | "customer_reminder"
  | "customer_review"
  | "business_new"
  | "business_cancelled"
  | "business_rescheduled";

type EventRow = {
  id: number;
  kind: EventKind;
  payload: { previous_starts_at?: string; reason?: string | null };
  attempts: number;
  appointment_id: string;
  status: string;
  starts_at: string;
  ends_at: string;
  service_name: string;
  price_cents: number;
  currency: string;
  customer_notes: string;
  cancellation_reason: string | null;
  is_flexible: boolean;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  customer_user_id: string | null;
  business_id: string;
  business_name: string;
  slug: string;
  logo_url: string | null;
  brand_color: string | null;
  business_email: string | null;
  business_phone: string | null;
  whatsapp: string | null;
  address: string;
  timezone: string;
  cancellation_window_hours: number;
  email_new_bookings: boolean;
  employee_name: string | null;
  has_review: boolean;
};

const MAX_ATTEMPTS = 5;
const site = () => env.siteUrl;
const absolute = (url: string | null) => (!url ? null : url.startsWith("http") ? url : `${site()}${url}`);
const digits = (phone: string) => phone.replace(/\D/g, "");

function when(row: EventRow, iso = row.starts_at) {
  return capitalize(formatInZone(iso, row.timezone, "EEEE d 'de' MMMM 'a las' h:mm a"));
}

/** "Miércoles 23…" → "miércoles 23…" for use mid-sentence (keeps "AM"). */
const lower = (text: string) => text.charAt(0).toLocaleLowerCase("es") + text.slice(1);

/** Joins a name into a sentence without doubling its final period ("Barber Co.."). */
const end = (name: string) => (name.endsWith(".") ? name : `${name}.`);

/** "hoy" / "mañana" / the full date, relative to the business's local day. */
function relativeDay(row: EventRow) {
  const day = formatInZone(row.starts_at, row.timezone, "yyyy-MM-dd");
  const today = formatInZone(new Date(), row.timezone, "yyyy-MM-dd");
  const tomorrow = formatInZone(new Date(Date.now() + 86_400_000), row.timezone, "yyyy-MM-dd");
  return day === today ? "hoy" : day === tomorrow ? "mañana" : `el ${formatInZone(row.starts_at, row.timezone, "EEEE d 'de' MMMM")}`;
}

function timeRange(row: EventRow) {
  return `${formatInZone(row.starts_at, row.timezone, "h:mm a")} – ${formatInZone(row.ends_at, row.timezone, "h:mm a")} (${tzAbbreviation(row.timezone, new Date(row.starts_at))})`;
}

function businessBrand(row: EventRow): EmailBrand {
  return { name: row.business_name, logoUrl: absolute(row.logo_url), color: row.brand_color };
}

function appointmentDetails(row: EventRow, opts: { forBusiness?: boolean } = {}): EmailDetail[] {
  const list: EmailDetail[] = [
    { label: "Servicio", value: row.service_name },
    { label: "Fecha", value: capitalize(formatInZone(row.starts_at, row.timezone, "EEEE d 'de' MMMM yyyy")) },
    { label: "Hora", value: timeRange(row) },
  ];
  if (row.employee_name) list.push({ label: "Profesional", value: row.employee_name });
  if (opts.forBusiness) {
    list.unshift({ label: "Cliente", value: row.customer_name });
    if (row.customer_phone) list.push({ label: "Teléfono del cliente", value: row.customer_phone, href: `tel:${digits(row.customer_phone)}` });
    if (row.customer_email) list.push({ label: "Correo del cliente", value: row.customer_email, href: `mailto:${row.customer_email}` });
    list.push({ label: "Horario", value: row.is_flexible ? "Flexible: puedes moverla si lo necesitas" : "Fijo" });
  } else {
    list.push({ label: "Precio", value: `${formatPrice(row.price_cents, row.currency)} · se paga en el negocio` });
    if (row.address) {
      list.push({ label: "Dirección", value: row.address, href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(row.address)}` });
    }
    if (row.whatsapp) list.push({ label: "WhatsApp", value: row.whatsapp, href: `https://wa.me/${digits(row.whatsapp)}` });
    else if (row.business_phone) list.push({ label: "Teléfono", value: row.business_phone, href: `tel:${digits(row.business_phone)}` });
  }
  return list;
}

function calendarEvent(row: EventRow, manageUrl: string) {
  return {
    uid: row.appointment_id,
    title: `${row.service_name} — ${row.business_name}`,
    start: row.starts_at,
    end: row.ends_at,
    location: row.address || undefined,
    description: [row.employee_name && `Con ${row.employee_name}`, `Gestiona tu cita: ${manageUrl}`].filter(Boolean).join("\n"),
  };
}

/** A link the customer can use: a fresh private link for guests, the account page otherwise. */
async function manageUrl(tx: Tx, row: EventRow, opts: { alwaysLink?: boolean } = {}) {
  if (row.customer_user_id && !opts.alwaysLink) return `${site()}/account/appointments`;
  const [link] = await tx<{ token: string }[]>`select public.issue_appointment_link(${row.appointment_id}) as token`;
  return `${site()}/cita/${link.token}`;
}

type Message = Omit<Email, "html" | "text"> & { content: EmailContent };

async function compose(tx: Tx, row: EventRow): Promise<Message[] | "skip"> {
  const customerTo = row.customer_email;
  const footerCustomer = `Recibes este correo porque tienes una cita en ${end(row.business_name)} Para cualquier cambio, responde a este correo o usa el botón.`;
  const policy = `Puedes cancelar gratis hasta ${row.cancellation_window_hours} horas antes.`;

  if (row.kind.startsWith("customer_")) {
    if (!customerTo) return "skip";
    const brand = businessBrand(row);
    const base = { to: customerTo, replyTo: row.business_email ?? undefined, fromName: row.business_name };
    const upcoming = row.status === "pending" || row.status === "confirmed";

    if (row.kind === "customer_booked" || row.kind === "customer_confirmed") {
      if (!upcoming) return "skip";
      const url = await manageUrl(tx, row);
      const pending = row.status === "pending";
      const event = calendarEvent(row, url);
      return [
        {
          ...base,
          subject: pending ? `Solicitud recibida: ${row.service_name} en ${row.business_name}` : `Cita confirmada: ${row.service_name}, ${when(row)}`,
          attachments: pending ? undefined : [{ filename: "cita.ics", content: buildIcs(event), contentType: "text/calendar; charset=utf-8; method=PUBLISH" }],
          content: {
            brand,
            preheader: `${when(row)}${row.employee_name ? ` con ${row.employee_name}` : ""}`,
            title: pending ? "Recibimos tu solicitud" : "Tu cita está confirmada",
            intro: pending
              ? `${row.business_name} revisará tu solicitud y te avisaremos en cuanto la confirme.`
              : `Te esperamos el ${lower(when(row))}.`,
            details: appointmentDetails(row),
            quote: row.customer_notes ? { label: "Tu nota", text: row.customer_notes } : undefined,
            primary: { label: "Ver, cambiar o cancelar", href: url },
            secondary: pending ? undefined : [{ label: "Añadir a Google Calendar", href: googleCalendarUrl(event) }],
            note: [policy, row.is_flexible ? "Marcaste tu horario como flexible: el negocio podría moverla y te avisaríamos." : ""].filter(Boolean).join(" "),
            footer: footerCustomer,
          },
        },
      ];
    }

    if (row.kind === "customer_reminder") {
      if (!upcoming) return "skip";
      const url = await manageUrl(tx, row);
      const day = relativeDay(row);
      const hour = formatInZone(row.starts_at, row.timezone, "h:mm a");
      return [
        {
          ...base,
          subject: `Recordatorio: ${row.service_name} ${day} a las ${hour}`,
          content: {
            brand,
            preheader: `${when(row)} en ${row.business_name}`,
            title: `Te esperamos ${day} a las ${hour}`,
            intro: `Este es un recordatorio de tu cita en ${end(row.business_name)} Si no puedes venir, avísanos para liberar el horario.`,
            details: appointmentDetails(row),
            primary: { label: "Ver, cambiar o cancelar", href: url },
            secondary: row.address ? [{ label: "Cómo llegar", href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(row.address)}` }] : undefined,
            note: policy,
            footer: footerCustomer,
          },
        },
      ];
    }

    if (row.kind === "customer_rescheduled") {
      if (!upcoming) return "skip";
      const url = await manageUrl(tx, row);
      const event = calendarEvent(row, url);
      return [
        {
          ...base,
          subject: `Tu cita en ${row.business_name} cambió de hora`,
          attachments: [{ filename: "cita.ics", content: buildIcs({ ...event, sequence: 1 }), contentType: "text/calendar; charset=utf-8; method=PUBLISH" }],
          content: {
            brand,
            preheader: `Nueva hora: ${when(row)}`,
            title: "Tu cita cambió de hora",
            intro: `${row.business_name} movió tu cita. Estos son los nuevos datos:`,
            change: row.payload.previous_starts_at ? { before: when(row, row.payload.previous_starts_at), after: when(row) } : undefined,
            details: appointmentDetails(row),
            primary: { label: "¿No te viene bien? Cámbiala", href: url },
            secondary: [{ label: "Añadir a Google Calendar", href: googleCalendarUrl(event) }],
            note: row.is_flexible ? "Marcaste tu reserva como flexible, por eso el negocio pudo moverla." : undefined,
            footer: footerCustomer,
          },
        },
      ];
    }

    if (row.kind === "customer_cancelled") {
      return [
        {
          ...base,
          subject: `Tu cita en ${row.business_name} fue cancelada`,
          content: {
            brand,
            preheader: `${row.service_name}, ${when(row)}`,
            title: "Tu cita fue cancelada",
            intro: `${row.business_name} canceló tu cita de ${row.service_name} del ${lower(when(row))}.`,
            quote: row.cancellation_reason ? { label: "Motivo", text: row.cancellation_reason } : undefined,
            primary: { label: "Reservar otra hora", href: `${site()}/b/${row.slug}/book` },
            note: "Si crees que es un error, responde a este correo.",
            footer: footerCustomer,
          },
        },
      ];
    }

    if (row.kind === "customer_review") {
      if (row.status !== "completed" || row.has_review) return "skip";
      const url = await manageUrl(tx, row, { alwaysLink: true });
      return [
        {
          ...base,
          subject: `¿Qué tal tu visita a ${row.business_name}?`,
          content: {
            brand,
            preheader: "Tu opinión ayuda a otras personas a elegir. Te toma 10 segundos.",
            title: `¿Qué tal tu ${row.service_name.toLowerCase()}?`,
            intro: `Gracias por visitar ${end(row.business_name)} Toca las estrellas para valorar tu visita.`,
            stars: (n) => `${url}?valorar=${n}#opinar`,
            footer: footerCustomer,
          },
        },
      ];
    }
  }

  // Business alerts go to owners and managers.
  if ((row.kind === "business_new" && !row.email_new_bookings) || !row.kind.startsWith("business_")) return "skip";
  const recipients = await tx<{ email: string }[]>`
    select p.email from public.business_members m join public.profiles p on p.id = m.user_id
    where m.business_id = ${row.business_id} and m.role in ('owner', 'manager') and p.is_active`;
  if (recipients.length === 0) return "skip";
  const brand: EmailBrand = { name: "Tempo" };
  const href = `${site()}/dashboard/appointments?id=${row.appointment_id}`;
  const footer = `Recibes este correo porque gestionas ${row.business_name} en Tempo. Puedes desactivar los avisos de reservas nuevas en Ajustes.`;
  const make = (content: Omit<EmailContent, "brand" | "footer">, subject: string): Message[] =>
    recipients.map((r) => ({
      to: r.email,
      subject,
      replyTo: row.customer_email ?? undefined,
      content: { brand, footer, ...content },
    }));

  if (row.kind === "business_new") {
    const pending = row.status === "pending";
    return make(
      {
        preheader: `${row.customer_name} · ${row.service_name} · ${when(row)}`,
        title: pending ? "Nueva solicitud por confirmar" : "Nueva reserva",
        intro: pending
          ? `${row.customer_name} quiere reservar. Confírmala o recházala desde el panel.`
          : `${row.customer_name} reservó en ${end(row.business_name)}`,
        details: appointmentDetails(row, { forBusiness: true }),
        quote: row.customer_notes ? { label: "Nota del cliente", text: row.customer_notes } : undefined,
        primary: { label: pending ? "Revisar y confirmar" : "Ver en el panel", href },
      },
      `${pending ? "Por confirmar" : "Nueva reserva"}: ${row.customer_name} · ${formatInZone(row.starts_at, row.timezone, "EEE d MMM, h:mm a")}`,
    );
  }
  if (row.kind === "business_cancelled") {
    return make(
      {
        preheader: `${row.service_name} · ${when(row)}`,
        title: "Un cliente canceló su cita",
        intro: `${row.customer_name} canceló ${row.service_name} del ${lower(when(row))}. El horario quedó libre.`,
        details: appointmentDetails(row, { forBusiness: true }),
        quote: row.payload.reason ? { label: "Motivo", text: row.payload.reason } : undefined,
        primary: { label: "Ver en el panel", href },
      },
      `Cancelada: ${row.customer_name} · ${formatInZone(row.starts_at, row.timezone, "EEE d MMM, h:mm a")}`,
    );
  }
  return make(
    {
      preheader: `Nueva hora: ${when(row)}`,
      title: "Un cliente cambió la hora de su cita",
      intro: `${row.customer_name} movió su cita de ${row.service_name}.`,
      change: row.payload.previous_starts_at ? { before: when(row, row.payload.previous_starts_at), after: when(row) } : undefined,
      details: appointmentDetails(row, { forBusiness: true }),
      primary: { label: "Ver en el panel", href },
    },
    `Cambio de hora: ${row.customer_name} · ${formatInZone(row.starts_at, row.timezone, "EEE d MMM, h:mm a")}`,
  );
}

let running = false;

/**
 * Sends due emails. Safe to call often and from several places: rows are
 * claimed with SKIP LOCKED, and a failed send is retried with backoff.
 */
export async function processEmailOutbox(limit = 25) {
  if (running) return { sent: 0, skipped: 0, failed: 0, reminders: 0 };
  running = true;
  const stats = { sent: 0, skipped: 0, failed: 0, reminders: 0 };
  try {
    const [{ count }] = await asSystem((tx) => tx<{ count: number }[]>`select public.queue_due_reminders() as count`);
    stats.reminders = count;

    await asSystem(async (tx) => {
      // Old login attempts and stale emails (nobody wants a 3-day-old confirmation).
      await tx`delete from auth.login_attempts where created_at < now() - interval '2 days'`;
      await tx`update public.email_events set sent_at = now(), last_error = 'omitido: demasiado antiguo'
               where sent_at is null and created_at < now() - interval '2 days'`;
    });

    if (!emailConfigured()) {
      const skipped = await asSystem((tx) => tx`
        update public.email_events set sent_at = now(), last_error = 'omitido: correo no configurado'
        where sent_at is null and run_after <= now() returning id`);
      stats.skipped += skipped.length;
      return stats;
    }

    const rows = await asSystem((tx) => tx<EventRow[]>`
      with claimed as (
        update public.email_events e set claimed_at = now(), attempts = e.attempts + 1
        where e.id in (
          select id from public.email_events
          where sent_at is null and run_after <= now() and attempts < ${MAX_ATTEMPTS}
            and (claimed_at is null or claimed_at < now() - interval '5 minutes')
          order by id
          limit ${limit}
          for update skip locked)
        returning e.*
      )
      select e.id, e.kind, e.payload, e.attempts, a.id as appointment_id, a.status, a.starts_at, a.ends_at,
             a.service_name, a.price_cents, a.currency, a.customer_notes, a.cancellation_reason, a.is_flexible,
             c.full_name as customer_name, coalesce(c.email, p.email) as customer_email, c.phone as customer_phone,
             c.user_id as customer_user_id,
             b.id as business_id, b.name as business_name, b.slug, b.logo_url, b.brand_color, b.email as business_email,
             b.phone as business_phone, b.whatsapp, b.timezone,
             concat_ws(', ', nullif(b.address_line, ''), nullif(b.city, ''), nullif(b.region, '')) as address,
             s.cancellation_window_hours, s.email_new_bookings,
             emp.full_name as employee_name,
             exists (select 1 from public.reviews r where r.appointment_id = a.id) as has_review
      from claimed e
      join public.appointments a on a.id = e.appointment_id
      join public.customers c on c.id = a.customer_id
      left join public.profiles p on p.id = c.user_id
      join public.businesses b on b.id = a.business_id
      join public.business_settings s on s.business_id = a.business_id
      left join public.employees emp on emp.id = a.employee_id
      order by e.id`);

    for (const row of rows) {
      try {
        const messages = await asSystem((tx) => compose(tx, row));
        if (messages === "skip") {
          await asSystem((tx) => tx`update public.email_events set sent_at = now(), last_error = 'omitido' where id = ${row.id}`);
          stats.skipped++;
          continue;
        }
        for (const m of messages) {
          const { html, text } = renderEmail(m.content);
          await sendEmail({ to: m.to, subject: m.subject, html, text, replyTo: m.replyTo, attachments: m.attachments, fromName: m.fromName });
          // Stay under the provider's per-second limit (Resend: 2 requests/second by default).
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
        await asSystem((tx) => tx`update public.email_events set sent_at = now(), last_error = null where id = ${row.id}`);
        stats.sent++;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[email] event ${row.id} (${row.kind}) failed:`, message);
        // Retry in 1, 4, 9, 16 minutes.
        await asSystem((tx) => tx`
          update public.email_events
          set claimed_at = null, last_error = ${message.slice(0, 500)},
              run_after = now() + make_interval(mins => ${row.attempts * row.attempts})
          where id = ${row.id}`);
        stats.failed++;
      }
    }
    return stats;
  } finally {
    running = false;
  }
}
