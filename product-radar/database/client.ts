/**
 * Lazily created PostgreSQL pool and Drizzle client. The pool is only opened
 * on first use, so importing this module during `next build` does not need a
 * database connection.
 */
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Either the database or an open transaction. */
export type Executor = Database | Transaction;

const globalForDb = globalThis as unknown as { radarPool?: Pool; radarDb?: Database };

export function getPool(): Pool {
  if (!globalForDb.radarPool) {
    globalForDb.radarPool = new Pool({
      connectionString: env().DATABASE_URL,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return globalForDb.radarPool;
}

export function getDb(): Database {
  if (!globalForDb.radarDb) {
    globalForDb.radarDb = drizzle(getPool(), { schema });
  }
  return globalForDb.radarDb;
}

/** Proxy so call sites can write `db.select()` without creating the pool at import time. */
export const db = new Proxy({} as Database, {
  get(_target, property, receiver) {
    const real = getDb();
    const value = Reflect.get(real, property, receiver);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export async function closeDb(): Promise<void> {
  const pool = globalForDb.radarPool;
  globalForDb.radarPool = undefined;
  globalForDb.radarDb = undefined;
  if (pool) await pool.end();
}

export { schema };
