/**
 * Creates the first administrator, or promotes an existing account.
 * Credentials come from environment variables, never from the command line
 * history or a chat:
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run admin:create
 *   npm run admin:create -- --promote user@example.com
 * The account is marked as verified because the operator vouches for it.
 */
import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const { closeDb, getDb } = await import("../database/client");
  const { account, user } = await import("../database/schema");
  const { audit } = await import("../services/audit");
  const { onUserCreated } = await import("../services/billing/billing-service");
  const { hashPassword } = await import("better-auth/crypto");
  const { sql } = await import("drizzle-orm");
  const db = getDb();

  const promoteIndex = process.argv.indexOf("--promote");
  if (promoteIndex > -1) {
    const email = process.argv[promoteIndex + 1]?.trim().toLowerCase();
    if (!email) throw new Error("usage: npm run admin:create -- --promote email");
    const updated = await db.update(user).set({ role: "admin", updatedAt: new Date() }).where(sql`lower(${user.email}) = ${email}`).returning({ id: user.id });
    if (updated.length === 0) throw new Error("no account with this e-mail");
    await audit(null, "user.role_changed", { type: "user", id: updated[0].id }, { to: "admin", via: "cli" });
    console.log("account promoted to administrator");
    await closeDb();
    return;
  }

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error("set ADMIN_EMAIL and ADMIN_PASSWORD in the environment");
  if (password.length < 12 || password.length > 128) throw new Error("ADMIN_PASSWORD must contain 12 to 128 characters");
  const [existing] = await db.select({ id: user.id }).from(user).where(sql`lower(${user.email}) = ${email}`);
  if (existing) throw new Error("an account already uses this e-mail: use --promote");

  const id = randomUUID();
  const now = new Date();
  await db.insert(user).values({ id, name: "Administrateur", email, emailVerified: true, role: "admin", createdAt: now, updatedAt: now });
  await db.insert(account).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(password), createdAt: now, updatedAt: now });
  await onUserCreated({ id, email, emailVerified: true });
  await audit(null, "user.admin_created", { type: "user", id }, { via: "cli" });
  console.log("administrator created");
  await closeDb();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
