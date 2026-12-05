/**
 * Loads (or removes) the demonstration catalogue. Demo rows are flagged and
 * shown in their own view; they never mix with real data.
 *   npm run db:seed-demo            load or reload the demo set
 *   npm run db:seed-demo -- --purge remove it
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const { closeDb } = await import("../database/client");
  const { purgeDemoData, seedDemoData } = await import("../services/demo");
  if (process.argv.includes("--purge")) {
    const removed = await purgeDemoData(null);
    console.log(`demo data removed (${removed} products)`);
  } else {
    const created = await seedDemoData(null);
    console.log(`demo data loaded (${created} products)`);
  }
  await closeDb();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
