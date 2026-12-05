/**
 * Runs an automation once, with the same retries as the scheduled endpoint.
 *   npm run jobs:run -- expire_subscriptions
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const { closeDb } = await import("../database/client");
  const { isJobKey, JOB_KEYS, runJob } = await import("../services/jobs");
  const job = process.argv[2];
  if (!job || !isJobKey(job)) throw new Error(`usage: npm run jobs:run -- <${JOB_KEYS.join("|")}>`);
  const summary = await runJob(job, "cli");
  console.log(JSON.stringify(summary, null, 2));
  await closeDb();
  if (summary.status === "failed") process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
