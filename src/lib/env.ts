/**
 * Centralised environment access. Server-only secrets (DATABASE_URL,
 * AUTH_SECRET, RESEND_API_KEY, SMTP_URL) are read where they are used and never imported
 * into client components.
 */
export const env = {
  // On Railway the public domain is available at runtime even before
  // NEXT_PUBLIC_SITE_URL is set, so server-side links still work.
  siteUrl: (
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "http://localhost:3000")
  ).replace(/\/+$/, ""),
};
