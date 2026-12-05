import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import { test, type APIRequestContext, type Browser } from "@playwright/test";
import { db, newAdmin, newCustomer, recordPayment } from "../e2e/helpers";

/**
 * Measures the standalone production build on this machine: page timings and
 * weights in a fresh browser context, then latency under a small concurrent
 * load. Results are written to documentation/mesures/performance.json.
 */

type PageMeasure = { path: string; status: number; ttfbMs: number; domContentLoadedMs: number; loadMs: number; lcpMs: number | null; htmlKB: number; jsKB: number; cssKB: number; totalKB: number; requests: number };
type LoadMeasure = { path: string; requests: number; concurrency: number; errors: number; p50Ms: number; p95Ms: number; maxMs: number; perSecond: number };

const round = (n: number, d = 0) => Math.round(n * 10 ** d) / 10 ** d;

async function measurePage(browser: Browser, storageState: Awaited<ReturnType<import("@playwright/test").BrowserContext["storageState"]>> | undefined, path: string): Promise<PageMeasure> {
  const context = await browser.newContext({ storageState });
  const page = await context.newPage();
  const response = await page.goto(path, { waitUntil: "load" });
  await page.waitForTimeout(300);
  const m = await page.evaluate(async () => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    const lcp = await new Promise<number | null>((resolve) => {
      let last: number | null = null;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) last = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      setTimeout(() => resolve(last), 200);
    });
    const sum = (filter: (r: PerformanceResourceTiming) => boolean) => resources.filter(filter).reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0);
    return {
      ttfb: nav.responseStart - nav.requestStart,
      dcl: nav.domContentLoadedEventEnd - nav.startTime,
      load: nav.loadEventEnd - nav.startTime,
      lcp,
      html: nav.transferSize || nav.encodedBodySize,
      js: sum((r) => r.initiatorType === "script" || r.name.endsWith(".js")),
      css: sum((r) => r.initiatorType === "link" && r.name.endsWith(".css")),
      all: sum(() => true),
      count: resources.length,
    };
  });
  await context.close();
  return {
    path,
    status: response?.status() ?? 0,
    ttfbMs: round(m.ttfb),
    domContentLoadedMs: round(m.dcl),
    loadMs: round(m.load),
    lcpMs: m.lcp === null ? null : round(m.lcp),
    htmlKB: round(m.html / 1024, 1),
    jsKB: round(m.js / 1024, 1),
    cssKB: round(m.css / 1024, 1),
    totalKB: round((m.html + m.all) / 1024, 1),
    requests: m.count + 1,
  };
}

async function load(request: APIRequestContext, path: string, total: number, concurrency: number): Promise<LoadMeasure> {
  const durations: number[] = [];
  let errors = 0;
  let next = 0;
  const started = performance.now();
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < total) {
        next += 1;
        const t0 = performance.now();
        const response = await request.get(path, { maxRedirects: 0 });
        durations.push(performance.now() - t0);
        if (response.status() !== 200) errors += 1;
        await response.body();
      }
    }),
  );
  const elapsed = (performance.now() - started) / 1000;
  durations.sort((a, b) => a - b);
  const at = (q: number) => durations[Math.min(durations.length - 1, Math.floor(q * durations.length))];
  return { path, requests: durations.length, concurrency, errors, p50Ms: round(at(0.5)), p95Ms: round(at(0.95)), maxMs: round(durations[durations.length - 1]), perSecond: round(durations.length / elapsed, 1) };
}

test("mesures de performance du build autonome", async ({ browser }) => {
  const admin = await newAdmin(browser);
  const customer = await newCustomer(browser, "perf");
  await recordPayment(admin.page, { email: customer.email });
  await admin.context.close();
  const state = await customer.context.storageState();
  const { rows } = await db.query<{ id: string; slug: string }>(
    "select p.id, p.slug from products p join lateral (select total from score_snapshots s where s.product_id = p.id order by computed_at desc limit 1) s on true where p.is_demo order by s.total desc limit 3",
  );

  const publicPaths = ["/", "/tarifs", "/fonctionnalites", "/faq", "/connexion"];
  const appPaths = ["/app", "/app/produits", `/app/produits/${rows[0].slug}`, "/app/tendances", `/app/comparer?ids=${rows.map((r) => r.id).join(",")}`, `/app/analyste?produit=${rows[0].slug}`, "/app/abonnement"];
  const pages: PageMeasure[] = [];
  for (const path of publicPaths) pages.push(await measurePage(browser, undefined, path));
  for (const path of appPaths) pages.push(await measurePage(browser, state, path));

  const loads: LoadMeasure[] = [];
  loads.push(await load(customer.page.request, "/", 200, 10));
  loads.push(await load(customer.page.request, "/app/produits", 200, 10));
  loads.push(await load(customer.page.request, `/app/produits/${rows[0].slug}`, 200, 10));
  loads.push(await load(customer.page.request, "/api/exports/produits", 50, 5));
  await customer.context.close();

  const result = {
    measuredAt: new Date().toISOString(),
    machine: { cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model ?? "inconnu", memoryGB: round(os.totalmem() / 1024 ** 3, 1), node: process.version },
    setup: "Build autonome Next.js (NODE_ENV=production), PostgreSQL local, base e2e avec données de démonstration, Chromium sans limitation réseau ni processeur.",
    pages,
    loads,
  };
  console.table(pages);
  console.table(loads);
  await mkdir("documentation/mesures", { recursive: true });
  await writeFile("documentation/mesures/performance.json", `${JSON.stringify(result, null, 2)}\n`, "utf8");
});
