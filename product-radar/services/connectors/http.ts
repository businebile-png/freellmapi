/**
 * HTTP helper for authorised data connectors: timeout, bounded retries on
 * temporary failures (429, 5xx, network) with backoff, and an optional
 * response cache stored in PostgreSQL.
 */
import { eq } from "drizzle-orm";
import { db } from "@/database/client";
import { apiCache } from "@/database/schema";

export class ConnectorError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = "ConnectorError";
  }
}

export type FetchJsonOptions = {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  retries?: number;
  cache?: { key: string; ttlSeconds: number };
  /** Injected in tests. */
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function fetchJson<T>(url: string, options: FetchJsonOptions = {}): Promise<T> {
  const { cache } = options;
  if (cache) {
    const [hit] = await db.select().from(apiCache).where(eq(apiCache.key, cache.key));
    if (hit && hit.expiresAt.getTime() > Date.now()) return hit.value as T;
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const retries = options.retries ?? 2;
  let lastError: ConnectorError | null = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10_000);
    try {
      const response = await fetchImpl(url, {
        method: options.method ?? "GET",
        headers: { Accept: "application/json", ...options.headers },
        body: options.body,
        signal: controller.signal,
        cache: "no-store",
      });
      if (response.ok) {
        const value = (await response.json()) as T;
        if (cache) {
          const expiresAt = new Date(Date.now() + cache.ttlSeconds * 1000);
          await db
            .insert(apiCache)
            .values({ key: cache.key, value: value as object, fetchedAt: new Date(), expiresAt })
            .onConflictDoUpdate({ target: apiCache.key, set: { value: value as object, fetchedAt: new Date(), expiresAt } });
        }
        return value;
      }
      lastError = new ConnectorError(`Réponse HTTP ${response.status}`, response.status);
      const temporary = response.status === 429 || response.status >= 500;
      if (!temporary || attempt === retries) throw lastError;
      const retryAfter = Number(response.headers.get("retry-after"));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 10) * 1000 : 500 * 4 ** attempt);
    } catch (error) {
      if (error instanceof ConnectorError) throw error;
      lastError = new ConnectorError(controller.signal.aborted ? "Délai de réponse dépassé" : "Service injoignable");
      if (attempt === retries) throw lastError;
      await sleep(500 * 4 ** attempt);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new ConnectorError("Échec de la requête");
}
