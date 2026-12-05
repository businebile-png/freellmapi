import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/database/client";
import { user, type UserRole } from "@/database/schema";
import { onUserCreated } from "@/services/billing/billing-service";

export const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);

/** Empties every application table of the test database. */
export async function resetDatabase(): Promise<void> {
  const { rows } = await db.execute<{ tablename: string }>(sql`select tablename from pg_tables where schemaname = 'public'`);
  if (rows.length === 0) return;
  const list = rows.map((r) => `"public"."${r.tablename}"`).join(", ");
  await db.execute(sql.raw(`truncate table ${list} restart identity cascade`));
}

let counter = 0;

export async function createUser(options: { email?: string; verified?: boolean; role?: UserRole } = {}) {
  counter += 1;
  const id = randomUUID();
  const email = (options.email ?? `user${counter}-${id.slice(0, 6)}@example.test`).toLowerCase();
  const now = new Date();
  await db.insert(user).values({ id, name: `Utilisateur ${counter}`, email, emailVerified: options.verified ?? true, role: options.role ?? "user", createdAt: now, updatedAt: now });
  await onUserCreated({ id, email, emailVerified: options.verified ?? true });
  return { id, email, role: options.role ?? ("user" as UserRole) };
}

export const DAY = 86_400_000;
