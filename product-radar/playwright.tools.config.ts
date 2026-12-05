import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

/**
 * On-demand tools that reuse the end-to-end server (standalone build, e2e
 * database): performance measurements and documentation screenshots.
 * They are not tests and are not part of `npm run test:e2e`.
 *   npm run build && npx playwright test -c playwright.tools.config.ts --trace off
 */
export default defineConfig({
  ...base,
  testDir: "./tests/tools",
  timeout: 300_000,
});
