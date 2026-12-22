/**
 * HTML email layout. Table-based with inline styles so it renders the same in
 * Gmail, Apple Mail and Outlook; buttons are "bulletproof" (the coloured cell
 * is the button, so Outlook keeps the padding).
 */

export type EmailBrand = {
  /** Shown in the header: the business for customer emails, the platform otherwise. */
  name: string;
  /** Absolute URL of a square logo. */
  logoUrl?: string | null;
  /** Button colour; must keep white text readable. */
  color?: string | null;
};

export type EmailDetail = { label: string; value: string; href?: string };

export type EmailContent = {
  brand: EmailBrand;
  /** Inbox preview text shown next to the subject. */
  preheader: string;
  title: string;
  intro: string;
  /** Before → after, e.g. a moved appointment. */
  change?: { before: string; after: string };
  details?: EmailDetail[];
  /** Optional quoted text (a cancellation reason, a customer's note). */
  quote?: { label: string; text: string };
  primary?: { label: string; href: string };
  secondary?: { label: string; href: string }[];
  /** Star rating links (1–5) for review requests. */
  stars?: (rating: number) => string;
  note?: string;
  /** Why the person gets this email, shown in the footer. */
  footer: string;
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const DEFAULT_COLOR = "#0066cc";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function button(label: string, href: string, color: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px"><tr>
<td align="center" bgcolor="${color}" style="border-radius:12px;background:${color}">
<a href="${esc(href)}" target="_blank" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:16px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:12px">${esc(label)}</a>
</td></tr></table>`;
}

export function renderEmail(c: EmailContent): { html: string; text: string } {
  const color = c.brand.color || DEFAULT_COLOR;
  const logo = c.brand.logoUrl
    ? `<img src="${esc(c.brand.logoUrl)}" width="44" height="44" alt="" style="display:block;width:44px;height:44px;border-radius:12px;object-fit:cover;border:0">`
    : `<div style="width:44px;height:44px;border-radius:12px;background:${color};color:#ffffff;font-family:${FONT};font-size:16px;font-weight:700;line-height:44px;text-align:center">${esc(initials(c.brand.name))}</div>`;

  const change = c.change
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-radius:14px;background:#f5f5f7"><tr><td style="padding:14px 16px;font-family:${FONT}">
<div style="font-size:13px;color:#86868b">Antes</div>
<div style="font-size:15px;color:#86868b;text-decoration:line-through;margin-bottom:8px">${esc(c.change.before)}</div>
<div style="font-size:13px;color:#86868b">Ahora</div>
<div style="font-size:17px;font-weight:600;color:#1d1d1f">${esc(c.change.after)}</div>
</td></tr></table>`
    : "";

  const details = c.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-radius:14px;border:1px solid #e5e5ea">${c.details
        .map(
          (d, i) => `<tr><td style="padding:12px 16px;${i ? "border-top:1px solid #e5e5ea;" : ""}font-family:${FONT}">
<div style="font-size:13px;line-height:18px;color:#86868b">${esc(d.label)}</div>
<div style="font-size:15px;line-height:21px;color:#1d1d1f;font-weight:500">${
            d.href ? `<a href="${esc(d.href)}" target="_blank" style="color:${color};text-decoration:none">${esc(d.value)}</a>` : esc(d.value)
          }</div></td></tr>`,
        )
        .join("")}</table>`
    : "";

  const quote = c.quote
    ? `<div style="margin:0 0 20px;padding:12px 16px;border-left:3px solid ${color};background:#f5f5f7;border-radius:0 12px 12px 0;font-family:${FONT}">
<div style="font-size:13px;color:#86868b">${esc(c.quote.label)}</div>
<div style="font-size:15px;line-height:21px;color:#1d1d1f">${esc(c.quote.text)}</div></div>`
    : "";

  const stars = c.stars
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr>${[1, 2, 3, 4, 5]
        .map(
          (n) =>
            `<td style="padding-right:6px"><a href="${esc(c.stars!(n))}" target="_blank" title="${n} de 5" style="display:inline-block;width:44px;height:44px;line-height:44px;text-align:center;border-radius:12px;background:#f5f5f7;font-size:24px;color:#ff9f0a;text-decoration:none">★</a></td>`,
        )
        .join("")}</tr></table>`
    : "";

  const secondary = c.secondary?.length
    ? `<p style="margin:4px 0 20px;font-family:${FONT};font-size:14px;line-height:22px">${c.secondary
        .map((s) => `<a href="${esc(s.href)}" target="_blank" style="color:${color};text-decoration:none;font-weight:500">${esc(s.label)}</a>`)
        .join(`<span style="color:#d2d2d7">&nbsp;&nbsp;·&nbsp;&nbsp;</span>`)}</p>`
    : "";

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<style>:root{color-scheme:light only;supported-color-schemes:light only}
/* Outlook.com dark mode: keep the card white and the text dark. */
[data-ogsc] .card{background:#ffffff !important}[data-ogsc] h1,[data-ogsc] p{color:#1d1d1f !important}</style>
<title>${esc(c.title)}</title>
</head>
<body style="margin:0;padding:0;background:#f5f5f7;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(c.preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:520px;background:#ffffff;border-radius:20px">
<tr><td style="padding:28px 28px 0">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:12px">${logo}</td>
<td style="font-family:${FONT};font-size:17px;font-weight:600;color:#1d1d1f">${esc(c.brand.name)}</td>
</tr></table>
</td></tr>
<tr><td style="padding:24px 28px 28px">
<h1 style="margin:0 0 10px;font-family:${FONT};font-size:24px;line-height:30px;font-weight:700;color:#1d1d1f">${esc(c.title)}</h1>
<p style="margin:0 0 22px;font-family:${FONT};font-size:16px;line-height:24px;color:#424245">${esc(c.intro)}</p>
${change}${details}${quote}${stars}
${c.primary ? button(c.primary.label, c.primary.href, color) : ""}
${secondary}
${c.note ? `<p style="margin:0;font-family:${FONT};font-size:14px;line-height:21px;color:#6e6e73">${esc(c.note)}</p>` : ""}
</td></tr>
</table>
<p style="max-width:480px;margin:18px auto 0;font-family:${FONT};font-size:12px;line-height:18px;color:#86868b;text-align:center">${esc(c.footer)}</p>
</td></tr></table>
</body>
</html>`;

  const text = [
    c.brand.name,
    "",
    c.title,
    c.intro,
    c.change ? `\nAntes: ${c.change.before}\nAhora: ${c.change.after}` : "",
    c.details?.length ? "\n" + c.details.map((d) => `${d.label}: ${d.value}${d.href && !d.href.startsWith("tel:") ? ` (${d.href})` : ""}`).join("\n") : "",
    c.quote ? `\n${c.quote.label}: ${c.quote.text}` : "",
    c.stars ? `\nValora tu visita: ${c.stars(5).replace(/rating=5/, "rating=")}` : "",
    c.primary ? `\n${c.primary.label}: ${c.primary.href}` : "",
    ...(c.secondary ?? []).map((s) => `${s.label}: ${s.href}`),
    c.note ? `\n${c.note}` : "",
    `\n—\n${c.footer}`,
  ]
    .filter((line) => line !== "")
    .join("\n");

  return { html, text };
}
