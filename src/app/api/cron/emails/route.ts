import { timingSafeEqual } from "node:crypto";
import { cronSecret } from "@/lib/cron-secret";
import { processEmailOutbox } from "@/lib/outbox";

/** Sends due emails and queues reminders. Called every minute by the server itself (src/instrumentation.ts). */
export async function POST(request: Request) {
  const expected = cronSecret();
  const given = request.headers.get("x-cron-secret") ?? "";
  if (!expected || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    return Response.json(await processEmailOutbox());
  } catch (error) {
    console.error("[cron.emails] failed", error);
    return Response.json({ error: "Falló el envío de correos" }, { status: 500 });
  }
}
