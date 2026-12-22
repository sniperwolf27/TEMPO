/**
 * Runs once when the server starts. Schedules the email worker (reminders,
 * confirmations, business alerts) every minute by calling its own endpoint,
 * so the work happens inside a normal request with the app's server code.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build" || !process.env.DATABASE_URL) return;
  if (process.env.DISABLE_EMAIL_WORKER === "true") return;

  const { cronSecret } = await import("./lib/cron-secret");
  const secret = cronSecret();
  if (!secret) return;
  const url = `http://127.0.0.1:${process.env.PORT || 3000}/api/cron/emails`;

  const tick = async () => {
    try {
      const response = await fetch(url, { method: "POST", headers: { "x-cron-secret": secret }, signal: AbortSignal.timeout(55_000) });
      if (!response.ok) console.error(`[email-worker] ${response.status} ${await response.text()}`);
    } catch (error) {
      console.error("[email-worker] could not reach the server:", error instanceof Error ? error.message : error);
    }
  };
  setTimeout(() => {
    void tick();
    setInterval(() => void tick(), 60_000).unref();
  }, 15_000).unref();
}
