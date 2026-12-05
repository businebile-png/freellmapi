import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/database/client";
import { apiCache, jobRuns, productMetrics } from "@/database/schema";
import { isoDay } from "@/lib/format";
import { manualSourceFor } from "@/services/catalog";
import { refreshProduct } from "@/services/connectors";
import { ConnectorError, fetchJson } from "@/services/connectors/http";
import { collectWikipediaPageviews } from "@/services/connectors/wikipedia";
import { recordMetrics, saveNewProduct } from "@/services/data-entry";
import { exportMetricsCsv, productReportPdf } from "@/services/exports";
import { purgeTechnicalData, runJob } from "@/services/jobs";
import { consumeRateLimit } from "@/services/rate-limit";
import { createUser, DAY, hasTestDatabase, resetDatabase } from "../support/db";

const noSleep = async () => {};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe.skipIf(!hasTestDatabase)("automations, connectors, limits and exports (PostgreSQL)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("retries a failing automation and links the attempts", async () => {
    let calls = 0;
    const summary = await runJob("recompute_scores", "test", {
      sleep: noSleep,
      override: async () => {
        calls += 1;
        if (calls < 2) throw new Error("base indisponible");
        return { ok: true };
      },
    });
    expect(summary).toMatchObject({ status: "succeeded", attempts: 2 });
    const runs = await db.select().from(jobRuns).where(eq(jobRuns.job, "recompute_scores"));
    expect(runs).toHaveLength(2);
    const [first, second] = runs.sort((a, b) => a.attempt - b.attempt);
    expect(first.status).toBe("failed");
    expect(first.error).toBe("base indisponible");
    expect(second.retryOf).toBe(first.id);
  });

  it("records a final failure after the last attempt", async () => {
    const summary = await runJob("purge", "test", { sleep: noSleep, override: async () => Promise.reject(new Error("toujours en panne")) });
    expect(summary).toMatchObject({ status: "failed", attempts: 2, error: "toujours en panne" });
  });

  it("purges expired cache entries", async () => {
    await db.insert(apiCache).values([
      { key: "old", value: {}, expiresAt: new Date(Date.now() - DAY) },
      { key: "fresh", value: {}, expiresAt: new Date(Date.now() + DAY) },
    ]);
    const result = await purgeTechnicalData();
    expect(result.cache).toBe(1);
    expect((await db.select().from(apiCache)).map((r) => r.key)).toEqual(["fresh"]);
  });

  it("limits the number of calls per window", async () => {
    const now = new Date("2026-12-01T10:00:00Z");
    for (let i = 0; i < 3; i += 1) expect((await consumeRateLimit("k", 3, 60, now)).allowed).toBe(true);
    expect((await consumeRateLimit("k", 3, 60, now)).allowed).toBe(false);
    expect((await consumeRateLimit("k", 3, 60, new Date(now.getTime() + 61_000))).allowed).toBe(true);
  });

  it("retries temporary HTTP errors and stops on permanent ones", async () => {
    let calls = 0;
    const flaky: typeof fetch = async () => {
      calls += 1;
      return calls === 1 ? jsonResponse({}, 503) : jsonResponse({ ok: true });
    };
    expect(await fetchJson("https://example.test/a", { fetchImpl: flaky, sleep: noSleep })).toEqual({ ok: true });
    expect(calls).toBe(2);
    const missing: typeof fetch = async () => jsonResponse({}, 404);
    await expect(fetchJson("https://example.test/b", { fetchImpl: missing, sleep: noSleep })).rejects.toMatchObject({ status: 404 });
  });

  it("turns Wikipedia daily views into 7-day averages and reports missing articles", async () => {
    const today = new Date("2026-12-01T12:00:00Z");
    const items = Array.from({ length: 21 }, (_, i) => {
      const d = new Date(today.getTime() - (21 - i) * DAY);
      return { timestamp: `${isoDay(d).replaceAll("-", "")}00`, views: 70 };
    });
    let requested = "";
    const ok: typeof fetch = async (url) => {
      requested = String(url);
      return jsonResponse({ items });
    };
    const points = await collectWikipediaPageviews("fr:Gourde isotherme", today, { fetchImpl: ok, sleep: noSleep });
    expect(requested).toContain("/fr.wikipedia.org/all-access/user/Gourde_isotherme/daily/");
    expect(points).toHaveLength(3);
    expect(points.every((p) => p.value === 70 && p.metric === "wiki_pageviews")).toBe(true);
    const notFound: typeof fetch = async () => jsonResponse({}, 404);
    await expect(collectWikipediaPageviews("fr:Inexistant", new Date("2026-11-01T00:00:00Z"), { fetchImpl: notFound, sleep: noSleep })).rejects.toBeInstanceOf(ConnectorError);
  });

  it("records connector failures on the source instead of hiding them", async () => {
    const owner = await createUser();
    const product = await saveNewProduct(owner, { name: "Produit connecté", category: "Test", wikipediaArticle: "fr:Article_absent_pour_test" });
    const original = globalThis.fetch;
    globalThis.fetch = (async () => jsonResponse({}, 404)) as typeof fetch;
    try {
      const outcomes = await refreshProduct(product);
      expect(outcomes).toEqual([expect.objectContaining({ connector: "wikipedia_pageviews", status: "error" })]);
    } finally {
      globalThis.fetch = original;
    }
    expect(await db.select().from(productMetrics).where(eq(productMetrics.productId, product.id))).toHaveLength(0);
  });

  it("exports a PDF report and spreadsheet-safe CSV", async () => {
    const owner = await createUser();
    const product = await saveNewProduct(owner, { name: "=Produit piégé", category: "Test" });
    const source = await manualSourceFor(owner);
    await recordMetrics(owner, product.id, source.id, [{ metric: "price", value: 1990, currency: "EUR", observedOn: isoDay(new Date()) }]);
    const pdf = await productReportPdf(owner.id, product);
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
    const csv = await exportMetricsCsv(owner.id, product);
    expect(csv).toContain("19,90");
    expect(csv).toContain("Saisie manuelle");
  });
});
