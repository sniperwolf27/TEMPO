import { createHash } from "node:crypto";

/**
 * Shared secret for /api/cron/* (derived from AUTH_SECRET, so there is
 * nothing extra to configure). Also usable from an external scheduler with
 * the header `x-cron-secret`.
 */
export function cronSecret() {
  const secret = process.env.CRON_SECRET || process.env.AUTH_SECRET;
  return secret ? createHash("sha256").update(`tempo-cron:${secret}`).digest("hex") : null;
}
