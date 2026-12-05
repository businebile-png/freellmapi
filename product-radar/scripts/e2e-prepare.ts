/**
 * Prepares the disposable end-to-end database, then exits:
 * schema reset, migrations, demo data, one administrator, empty mail outbox.
 * Refuses to run unless DATABASE_URL names a database containing "e2e".
 */
import { rm } from "node:fs/promises";
import { loadEnvConfig } from "@next/env";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { execFileSync } from "node:child_process";

loadEnvConfig(process.cwd());

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/e2e/i.test(new URL(url).pathname)) throw new Error("DATABASE_URL must point to a database whose name contains 'e2e'.");
  const { closeDb, getDb } = await import("../database/client");
  const db = getDb();
  await db.execute(sql`drop schema if exists public cascade`);
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`create schema public`);
  await migrate(db, { migrationsFolder: "database/migrations" });
  const { seedDemoData } = await import("../services/demo");
  await seedDemoData(null);
  await closeDb();
  // The administrator is created through the documented CLI.
  execFileSync("npx", ["tsx", "scripts/create-admin.ts"], { stdio: "inherit", env: process.env });
  if (process.env.MAIL_OUTBOX_DIR) await rm(process.env.MAIL_OUTBOX_DIR, { recursive: true, force: true });
  console.log("e2e database ready");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
