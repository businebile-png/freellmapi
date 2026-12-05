import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${root}/` },
      // "server-only" throws when imported outside a React Server Component
      // bundle; tests run plain Node, so it resolves to an empty module.
      { find: /^server-only$/, replacement: `${root}/tests/support/empty-module.ts` },
    ],
  },
  test: {
    environment: "node",
    env: {
      NODE_ENV: "test",
      // Integration tests only ever use the dedicated test database.
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://unused@127.0.0.1:1/unused",
      BETTER_AUTH_SECRET: "test-secret-0123456789abcdef0123456789abcdef",
      APP_URL: "http://localhost:3000",
      ANTHROPIC_API_KEY: "",
      AI_MODEL: "",
      EBAY_CLIENT_ID: "",
      EBAY_CLIENT_SECRET: "",
      SMTP_URL: "",
      SUPPORT_EMAIL: "",
    },
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    globalSetup: ["tests/support/global-setup.ts"],
    // Integration tests share one PostgreSQL test database: run files serially.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
