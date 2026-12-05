/** Settings of the disposable end-to-end environment (test values only, no real secret). */
const PORT = 3100;

export const E2E = {
  port: PORT,
  baseURL: `http://localhost:${PORT}`,
  databaseUrl: process.env.E2E_DATABASE_URL ?? "postgresql://radar:radar_dev_password@localhost:5432/product_radar_e2e",
  outbox: `${process.cwd()}/.e2e/outbox`,
  adminEmail: "admin@product-radar.test",
  adminPassword: "e2e-admin-password-local-only",
  cronSecret: "e2e-cron-secret-0123456789abcdef0123456789",
  importToken: "e2e-import-token-0123456789abcdef012345678",
};
