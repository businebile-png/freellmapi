/**
 * Applies the SQL migrations in database/migrations (idempotent).
 *   npm run db:migrate
 */
import { loadEnvConfig } from "@next/env";
import { migrate } from "drizzle-orm/node-postgres/migrator";

loadEnvConfig(process.cwd());

async function main() {
  const { closeDb, getDb } = await import("../database/client");
  await migrate(getDb(), { migrationsFolder: "database/migrations" });
  await closeDb();
  console.log("migrations applied");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
