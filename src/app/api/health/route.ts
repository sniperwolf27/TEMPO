import { connection } from "next/server";

/**
 * Liveness check used by Railway (see railway.json). It only confirms the
 * server is up and answering, so a database blip never blocks a deploy.
 */
export async function GET() {
  await connection();
  return Response.json({ status: "ok", time: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
