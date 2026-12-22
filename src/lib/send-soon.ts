import "server-only";
import { after } from "next/server";
import { processEmailOutbox } from "@/lib/outbox";

/** After the response is sent, deliver the emails this request queued (confirmations, alerts). */
export function sendEmailsSoon() {
  after(async () => {
    try {
      await processEmailOutbox();
    } catch (error) {
      console.error("[email] outbox run failed", error);
    }
  });
}
