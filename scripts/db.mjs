#!/usr/bin/env node
/**
 * Database tasks for plain PostgreSQL (local or Railway).
 *
 *   node scripts/db.mjs migrate   apply pending files in db/migrations (idempotent)
 *   node scripts/db.mjs seed      load db/seed.sql demo data
 *   node scripts/db.mjs reset     drop everything, migrate and seed (development only)
 *   node scripts/db.mjs admin <email>   give an existing account the administrator role
 *
 * Reads DATABASE_URL from the environment, or from .env.local / .env.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

for (const file of [".env.local", ".env"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

const [command, ...flags] = process.argv.slice(2);
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL no está definida. Añádela a .env.local o a las variables del entorno.");
  process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {}, connection: { TimeZone: "UTC" } });
const MIGRATIONS = "db/migrations";

async function migrate() {
  // One migrator at a time, even if several instances start together.
  await sql`select pg_advisory_lock(7262311)`;
  try {
    await applyMigrations();
  } finally {
    await sql`select pg_advisory_unlock(7262311)`;
  }
}

async function applyMigrations() {
  await sql`create schema if not exists _migrations`;
  await sql`create table if not exists _migrations.applied (version text primary key, applied_at timestamptz not null default now())`;
  const applied = new Set((await sql`select version from _migrations.applied`).map((r) => r.version));
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  let count = 0;
  for (const file of files) {
    const version = file.replace(/\.sql$/, "");
    if (applied.has(version)) continue;
    process.stdout.write(`→ ${file} … `);
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(join(MIGRATIONS, file), "utf8"));
      await tx`insert into _migrations.applied (version) values (${version})`;
    });
    console.log("ok");
    count++;
  }
  console.log(count ? `${count} migración(es) aplicada(s).` : "La base de datos ya está al día.");
  await promoteAdminFromEnv();
}

/** ADMIN_EMAIL: the account with this email is made administrator (once it exists). */
async function promoteAdminFromEnv() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) return;
  const rows = await sql`update public.profiles set role = 'admin', is_active = true
                         where email = ${email} and (role <> 'admin' or not is_active) returning id`;
  if (rows.length) console.log(`${email} ahora es administrador (ADMIN_EMAIL).`);
}

async function seed() {
  if (process.env.NODE_ENV === "production" && !flags.includes("--force")) {
    throw new Error("El seed crea cuentas con contraseña conocida. Usa --force si de verdad es una instalación de demostración.");
  }
  process.stdout.write("→ db/seed.sql … ");
  await sql.begin((tx) => tx.unsafe(readFileSync("db/seed.sql", "utf8")));
  console.log("ok");
}

async function reset() {
  if (process.env.NODE_ENV === "production") throw new Error("reset no está permitido en producción.");
  await sql.unsafe(`
    drop schema if exists public cascade;
    drop schema if exists auth cascade;
    drop schema if exists extensions cascade;
    drop schema if exists _migrations cascade;
    create schema public;
    grant usage on schema public to public;
  `);
  console.log("Base de datos vaciada.");
  await migrate();
  await seed();
}

async function admin() {
  const email = flags.find((f) => !f.startsWith("--"))?.toLowerCase();
  if (!email) throw new Error("Indica el correo: npm run db:admin -- tu@correo.com");
  const rows = await sql`update public.profiles set role = 'admin', is_active = true where email = ${email} returning full_name`;
  if (!rows.length) throw new Error(`No hay ninguna cuenta con el correo ${email}. Regístrate primero en la app.`);
  console.log(`${rows[0].full_name || email} ahora es administrador.`);
}

const tasks = { migrate, seed, reset, admin };
try {
  if (!tasks[command]) throw new Error(`Comando desconocido: ${command ?? "(ninguno)"}. Usa migrate, seed, reset o admin.`);
  await tasks[command]();
} catch (error) {
  console.error(`\n✖ ${error.message}`);
  if (error.position) console.error(`  (posición ${error.position})`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
