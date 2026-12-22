import "server-only";
import nodemailer from "nodemailer";
import { renderEmail } from "@/lib/email-layout";

/**
 * Transactional email.
 *
 * - Resend (recommended): set RESEND_API_KEY. Sent through its HTTP API.
 * - Any SMTP provider: set SMTP_URL (e.g. smtps://user:pass@smtp.example.com:465).
 *
 * EMAIL_FROM is the sender, e.g. "Tempo <citas@tudominio.com>", on a domain
 * verified in Resend. Without it, Resend's test sender is used, which can only
 * deliver to the email of your own Resend account.
 */
const RESEND_TEST_SENDER = "Tempo <onboarding@resend.dev>";

export type EmailProvider = "resend" | "smtp" | null;

export function emailProvider(): EmailProvider {
  if (process.env.RESEND_API_KEY) return "resend";
  if (process.env.SMTP_URL && process.env.EMAIL_FROM) return "smtp";
  return null;
}

export function emailConfigured() {
  return emailProvider() !== null;
}

export function emailSender() {
  return process.env.EMAIL_FROM || (emailProvider() === "resend" ? RESEND_TEST_SENDER : "");
}

export type EmailAttachment = { filename: string; content: string; contentType: string };
export type Email = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
  /** Display name for the sender, e.g. the business ("Atelier Barber Co."); the address stays EMAIL_FROM's. */
  fromName?: string;
};

/** EMAIL_FROM with another display name: "Atelier Barber Co. <citas@tudominio.com>". */
function senderFor(fromName?: string) {
  const sender = emailSender();
  if (!fromName) return sender;
  const address = /<([^>]+)>/.exec(sender)?.[1] ?? sender;
  const name = fromName.replace(/["<>\r\n]/g, "").slice(0, 70);
  return `"${name}" <${address}>`;
}

let transport: ReturnType<typeof nodemailer.createTransport> | undefined;

/** Sends one email. Throws with the provider's reason if it is rejected. */
export async function sendEmail(email: Email): Promise<void> {
  const provider = emailProvider();
  if (provider === "resend") return sendWithResend(email);
  if (provider === "smtp") {
    transport ??= nodemailer.createTransport(process.env.SMTP_URL);
    await transport.sendMail({
      from: senderFor(email.fromName),
      to: email.to,
      subject: email.subject,
      html: email.html,
      text: email.text,
      replyTo: email.replyTo,
      attachments: email.attachments?.map((a) => ({ filename: a.filename, content: a.content, contentType: a.contentType })),
    });
    return;
  }
  throw new Error("El correo no está configurado (RESEND_API_KEY o SMTP_URL)");
}

async function sendWithResend({ to, subject, html, text, replyTo, attachments, fromName }: Email) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: senderFor(fromName),
      to: [to],
      subject,
      html,
      text,
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(attachments?.length
        ? // Resend infers the type from the file extension (.ics).
          { attachments: attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString("base64") })) }
        : {}),
    }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  }).catch((error: unknown) => {
    throw new Error(`No se pudo conectar con Resend: ${error instanceof Error ? error.message : String(error)}`);
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as { message?: string; name?: string } | null;
    const reason = error?.message ?? response.statusText;
    // The most common one: the test sender only delivers to the Resend account's own address.
    const hint = /testing emails|own email address|verify a domain/i.test(reason)
      ? " → Estás usando el remitente de prueba de Resend, que solo entrega a la dirección de tu cuenta de Resend. Verifica tu dominio en resend.com/domains y define EMAIL_FROM con una dirección de ese dominio."
      : /domain is not verified|not verified/i.test(reason)
        ? " → El dominio de EMAIL_FROM no está verificado en resend.com/domains."
        : response.status === 401 || response.status === 403
          ? " → Revisa que RESEND_API_KEY esté bien copiada y tenga permiso de envío."
          : response.status === 429
            ? " → Límite de envíos por segundo de Resend; se reintentará."
            : "";
    throw new Error(`Resend rechazó el correo (${response.status}${error?.name ? ` ${error.name}` : ""}): ${reason}${hint}`);
  }
}

/** Platform emails (password reset, test email) in the shared layout. */
export function emailLayout({ title, body, cta, href, note }: { title: string; body: string; cta: string; href: string; note: string }) {
  return renderEmail({
    brand: { name: "Tempo" },
    preheader: body,
    title,
    intro: body,
    primary: { label: cta, href },
    note,
    footer: "Recibes este correo por una acción en tu cuenta de Tempo.",
  }).html;
}
