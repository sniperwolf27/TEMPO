import "server-only";
import nodemailer from "nodemailer";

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

type Email = { to: string; subject: string; html: string; text: string; replyTo?: string };

let transport: ReturnType<typeof nodemailer.createTransport> | undefined;

/** Sends one email. Throws with the provider's reason if it is rejected. */
export async function sendEmail(email: Email): Promise<void> {
  const provider = emailProvider();
  if (provider === "resend") return sendWithResend(email);
  if (provider === "smtp") {
    transport ??= nodemailer.createTransport(process.env.SMTP_URL);
    await transport.sendMail({ from: emailSender(), to: email.to, subject: email.subject, html: email.html, text: email.text, replyTo: email.replyTo });
    return;
  }
  throw new Error("El correo no está configurado (RESEND_API_KEY o SMTP_URL)");
}

async function sendWithResend({ to, subject, html, text, replyTo }: Email) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: emailSender(), to: [to], subject, html, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  }).catch((error: unknown) => {
    throw new Error(`No se pudo conectar con Resend: ${error instanceof Error ? error.message : String(error)}`);
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as { message?: string; name?: string } | null;
    throw new Error(`Resend rechazó el correo (${response.status}${error?.name ? ` ${error.name}` : ""}): ${error?.message ?? response.statusText}`);
  }
}

/** Simple branded layout shared by every email. */
export function emailLayout({ title, body, cta, href, note }: { title: string; body: string; cta: string; href: string; note: string }) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:32px 16px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1d1d1f">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:18px;padding:32px">
      <tr><td>
        <p style="margin:0 0 24px;font-size:17px;font-weight:600">Tempo</p>
        <h1 style="margin:0 0 12px;font-size:22px;font-weight:600">${esc(title)}</h1>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#424245">${esc(body)}</p>
        <p style="margin:0 0 24px"><a href="${esc(href)}" style="display:inline-block;background:#0071e3;color:#ffffff;text-decoration:none;font-size:15px;font-weight:500;padding:12px 22px;border-radius:980px">${esc(cta)}</a></p>
        <p style="margin:0;font-size:13px;line-height:1.5;color:#86868b">${esc(note)}</p>
      </td></tr>
    </table>
  </body>
</html>`;
}
