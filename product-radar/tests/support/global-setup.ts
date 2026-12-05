/**
 * Vitest global setup. Integration tests run against the PostgreSQL database
 * named by TEST_DATABASE_URL (never the development or production database):
 * migrations are applied once here, and each suite truncates the tables.
 * Without TEST_DATABASE_URL, integration suites skip themselves.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

export default async function setup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  if (!/test/i.test(new URL(url).pathname)) {
    throw new Error("TEST_DATABASE_URL must point to a database whose name contains 'test'.");
  }
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: "database/migrations" });
  } finally {
    await pool.end();
  }
}
