import "server-only";
import nodemailer from "nodemailer";

/**
 * Transactional email over SMTP (Resend, Postmark, SES, Gmail…). Configure
 * SMTP_URL (e.g. smtps://user:pass@smtp.resend.com:465) and EMAIL_FROM.
 */
export function emailConfigured() {
  return Boolean(process.env.SMTP_URL && process.env.EMAIL_FROM);
}

let transport: ReturnType<typeof nodemailer.createTransport> | undefined;

export async function sendEmail({ to, subject, html, text }: { to: string; subject: string; html: string; text: string }) {
  if (!emailConfigured()) throw new Error("SMTP no está configurado");
  transport ??= nodemailer.createTransport(process.env.SMTP_URL);
  await transport.sendMail({ from: process.env.EMAIL_FROM, to, subject, html, text });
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
