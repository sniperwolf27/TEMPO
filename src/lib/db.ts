import "server-only";
import postgres from "postgres";

/**
 * PostgreSQL access (Railway or any plain Postgres).
 *
 * The app connects as the database owner. Every query that acts for a visitor
 * runs inside a transaction that first switches to the `anon` or
 * `authenticated` role and records the user id for `auth.uid()`, so Row Level
 * Security policies and SECURITY DEFINER functions authorize exactly as they
 * would behind an API gateway. Use `asSystem` only for trusted server work
 * (authentication, password resets) that must bypass RLS.
 */

export type Tx = postgres.TransactionSql;

const iso = (value: string) => value.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00");

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL no está definida. Configúrala con la URL de tu base de datos PostgreSQL (consulta el README).");
  return postgres(url, {
    max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    idle_timeout: 30,
    connect_timeout: 15,
    onnotice: () => {},
    connection: { TimeZone: "UTC", application_name: "tempo" },
    // Return values the way the app expects them: ISO timestamps and plain
    // dates as strings, counts and numerics as numbers.
    types: {
      timestamptz: { from: [1184], parse: iso },
      timestamp: { from: [1114], parse: (v: string) => v.replace(" ", "T") },
      date: { from: [1082], parse: (v: string) => v },
      int8: { from: [20], parse: Number },
      numeric: { from: [1700], parse: Number },
    },
  });
}

const globalForDb = globalThis as unknown as { __tempoSql?: ReturnType<typeof connect> };

export function sql() {
  globalForDb.__tempoSql ??= connect();
  return globalForDb.__tempoSql;
}

/** Run queries as a visitor: `userId` null means anonymous. */
export async function asUser<T>(userId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return sql().begin(async (tx) => {
    await tx`select set_config('role', ${userId ? "authenticated" : "anon"}, true),
                    set_config('request.jwt.claim.sub', ${userId ?? ""}, true)`;
    return fn(tx);
  }) as Promise<T>;
}

/** Trusted server work that bypasses RLS. Never pass user input as SQL. */
export async function asSystem<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return sql().begin((tx) => fn(tx)) as Promise<T>;
}

/** Shape of database errors the app inspects. */
export type DbError = { code?: string; message: string; hint?: string; detail?: string };

export function isDbError(error: unknown): error is DbError {
  return typeof error === "object" && error !== null && "message" in error && "code" in error;
}
