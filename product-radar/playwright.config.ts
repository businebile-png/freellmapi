import { defineConfig, devices } from "@playwright/test";
import { E2E } from "./tests/e2e/env";

/**
 * End-to-end tests against the standalone production build (`npm run build` first).
 * They use a disposable database (product_radar_e2e), capture e-mails as
 * files and disable the auth rate limits: these settings are for tests only.
 */

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: { baseURL: E2E.baseURL, trace: "off", locale: "fr-FR", timezoneId: "Europe/Paris" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // The deployed artefact: the standalone server, not `next start`.
    command: "npx tsx scripts/e2e-prepare.ts && node scripts/copy-standalone-assets.mjs && node .next/standalone/server.js",
    url: `${E2E.baseURL}/robots.txt`,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: "pipe",
    env: {
      NODE_ENV: "production",
      PORT: String(E2E.port),
      HOSTNAME: "localhost",
      DATABASE_URL: E2E.databaseUrl,
      APP_URL: E2E.baseURL,
      BETTER_AUTH_SECRET: "e2e-better-auth-secret-0123456789abcdef0123456789",
      AUTH_RATE_LIMIT: "off",
      MAIL_OUTBOX_DIR: E2E.outbox,
      CRON_SECRET: E2E.cronSecret,
      BEACONS_IMPORT_TOKEN: E2E.importToken,
      ADMIN_EMAIL: E2E.adminEmail,
      ADMIN_PASSWORD: E2E.adminPassword,
      SMTP_URL: "",
      ANTHROPIC_API_KEY: "",
      AI_MODEL: "",
      EBAY_CLIENT_ID: "",
      EBAY_CLIENT_SECRET: "",
      BEACONS_PRODUCT_URL: "",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
