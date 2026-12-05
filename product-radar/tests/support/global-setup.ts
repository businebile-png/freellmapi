/**
 * Vitest global setup. Integration tests need a PostgreSQL test database whose
 * URL is given by TEST_DATABASE_URL. The setup is a no-op for unit tests run
 * without it; integration suites skip themselves when it is missing.
 */
export default function setup(): void {}
