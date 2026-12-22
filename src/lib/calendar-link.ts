import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed link to an appointment's .ics file. The signature proves the server
 * issued it (nobody can make our domain serve arbitrary calendar events), and
 * the file is built from the database, never from the URL.
 */
function sign(appointmentId: string) {
  const secret = process.env.AUTH_SECRET || "dev-only-calendar-secret";
  return createHmac("sha256", secret).update(`ics:${appointmentId}`).digest("base64url").slice(0, 32);
}

export function calendarFileUrl(appointmentId: string) {
  return `/api/ics/${appointmentId}?s=${sign(appointmentId)}`;
}

export function validCalendarSignature(appointmentId: string, signature: string | null) {
  if (!signature) return false;
  const expected = Buffer.from(sign(appointmentId));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
