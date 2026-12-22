import { connection } from "next/server";
import { sql } from "@/lib/db";

/**
 * Liveness check used by Railway (see railway.json), plus a short database
 * diagnosis for whoever runs the deployment. It always answers 200 so a
 * database blip never blocks a deploy, and it only reports error codes —
 * never connection strings or data.
 */
export async function GET() {
  await connection();
  const database = await Promise.race([
    checkDatabase(),
    new Promise<{ status: "error"; code: string }>((resolve) => setTimeout(() => resolve({ status: "error", code: "TIMEOUT" }), 5000)),
  ]);
  return Response.json(
    {
      status: "ok",
      time: new Date().toISOString(),
      config: {
        databaseUrl: Boolean(process.env.DATABASE_URL),
        authSecret: (process.env.AUTH_SECRET?.length ?? 0) >= 32,
      },
      database,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

async function checkDatabase() {
  try {
    const db = sql();
    const [{ tracked, tables }] = await db<{ tracked: boolean; tables: boolean }[]>`
      select to_regclass('_migrations.applied') is not null as tracked,
             to_regclass('public.businesses') is not null as tables`;
    const migrations = tracked ? (await db<{ n: number }[]>`select count(*)::int as n from _migrations.applied`)[0].n : 0;
    return { status: tables ? ("ok" as const) : ("missing-tables" as const), migrations };
  } catch (error) {
    const e = error as { code?: string; errno?: string };
    return { status: "error" as const, code: String(e.code ?? e.errno ?? "UNKNOWN") };
  }
}
