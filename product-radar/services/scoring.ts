/**
 * Score computation from stored data, snapshots and the analyst dossier.
 * Scores are recalculated after every data change (manual entry, import,
 * connector refresh, deletion) and by the scheduled job for freshness.
 */
import { createHash } from "node:crypto";
import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/database/client";
import { productMetrics, products, scoreSnapshots, type MetricKind } from "@/database/schema";
import type { ProductDossier, SeriesSummary } from "@/features/analyst/analysis";
import { computeRadarScore, SCORE_VERSION, TREND_METRICS, type ScoreInput, type ScoreResult } from "@/features/scoring/radar-score";
import type { Point } from "@/features/trends/trend";
import { isoDay } from "@/lib/format";
import { getProductMetrics, getProductOffers, latestPriceOf, listProducts, type DataMode } from "@/services/catalog";
import { evaluateScoreAlerts } from "@/services/alerts";

export type ScoreSnapshot = typeof scoreSnapshots.$inferSelect;

type MetricRow = Awaited<ReturnType<typeof getProductMetrics>>[number];

/**
 * When several sources provide the same metric, their scales may differ, so
 * only the source with the most observations is used for that metric.
 */
function chooseSeries(metrics: MetricRow[]) {
  const byMetric = new Map<MetricKind, Map<string, MetricRow[]>>();
  for (const m of metrics) {
    const bySource = byMetric.get(m.metric) ?? new Map<string, MetricRow[]>();
    const list = bySource.get(m.sourceId) ?? [];
    list.push(m);
    bySource.set(m.sourceId, list);
    byMetric.set(m.metric, bySource);
  }
  const series: Partial<Record<MetricKind, Point[]>> = {};
  const chosen: { metric: MetricKind; rows: MetricRow[] }[] = [];
  for (const [metric, bySource] of byMetric) {
    const best = [...bySource.values()].sort((a, b) => b.length - a.length || b[0].sourceReliability - a[0].sourceReliability)[0];
    series[metric] = best.map((r) => ({ date: r.observedOn, value: r.value }));
    chosen.push({ metric, rows: best });
  }
  return { series, chosen };
}

export async function loadScoreContext(productId: string, today = isoDay(new Date())) {
  const [product] = await db.select().from(products).where(eq(products.id, productId));
  if (!product) throw new Error(`product ${productId} not found`);
  const metrics = await getProductMetrics(productId, product.isDemo);
  const offers = await getProductOffers(productId, product.isDemo);
  const { series, chosen } = chooseSeries(metrics);

  const sources = new Map<string, { id: string; name: string; reliability: number; lastPointDate: string | null }>();
  for (const m of metrics) {
    const s = sources.get(m.sourceId) ?? { id: m.sourceId, name: m.sourceName, reliability: m.sourceReliability, lastPointDate: null };
    if (!s.lastPointDate || m.observedOn > s.lastPointDate) s.lastPointDate = m.observedOn;
    sources.set(m.sourceId, s);
  }
  for (const o of offers) {
    const s = sources.get(o.sourceId);
    if (s && (!s.lastPointDate || o.observedOn > s.lastPointDate)) s.lastPointDate = o.observedOn;
  }

  const input: ScoreInput = {
    series,
    sources: [...sources.values()],
    offers: offers.map((o) => ({
      competitorId: o.competitorId,
      priceCents: o.priceCents,
      rating: o.rating,
      reviewCount: o.reviewCount,
      observedOn: o.observedOn,
    })),
    riskFlags: product.riskFlags,
    today,
  };
  return { product, metrics, offers, input, chosen };
}

function hashInput(input: ScoreInput): string {
  const { today: _today, ...stable } = input;
  return createHash("sha256").update(JSON.stringify({ version: SCORE_VERSION, stable })).digest("hex");
}

export async function getLatestScore(productId: string): Promise<ScoreSnapshot | null> {
  const [row] = await db.select().from(scoreSnapshots).where(eq(scoreSnapshots.productId, productId)).orderBy(desc(scoreSnapshots.computedAt)).limit(1);
  return row ?? null;
}

export async function getScoreHistory(productId: string, limit = 30) {
  const rows = await db
    .select({ total: scoreSnapshots.total, trendStatus: scoreSnapshots.trendStatus, computedAt: scoreSnapshots.computedAt })
    .from(scoreSnapshots)
    .where(eq(scoreSnapshots.productId, productId))
    .orderBy(desc(scoreSnapshots.computedAt))
    .limit(limit);
  return rows.reverse();
}

/** Recomputes the score; stores a snapshot only when something changed. */
export async function recomputeScore(productId: string, now = new Date()): Promise<{ snapshot: ScoreSnapshot; changed: boolean }> {
  const { product, input } = await loadScoreContext(productId, isoDay(now));
  const result = computeRadarScore(input);
  const inputsHash = hashInput(input);
  const previous = await getLatestScore(productId);
  if (
    previous &&
    previous.inputsHash === inputsHash &&
    previous.total === result.total &&
    previous.trendStatus === result.trend.status &&
    previous.algorithmVersion === result.version
  ) {
    return { snapshot: previous, changed: false };
  }
  const [snapshot] = await db
    .insert(scoreSnapshots)
    .values({
      productId,
      total: result.total,
      breakdown: result,
      trendStatus: result.trend.status,
      confidence: result.confidence,
      capped: result.capped,
      algorithmVersion: result.version,
      inputsHash,
      computedAt: now,
    })
    .returning();
  await evaluateScoreAlerts(product, previous, snapshot);
  return { snapshot, changed: true };
}

export async function recomputeAllScores(now = new Date()): Promise<{ processed: number; changed: number; failed: { productId: string; error: string }[] }> {
  const all = await db.select({ id: products.id }).from(products).orderBy(asc(products.createdAt));
  let changed = 0;
  const failed: { productId: string; error: string }[] = [];
  for (const { id } of all) {
    try {
      const r = await recomputeScore(id, now);
      if (r.changed) changed += 1;
    } catch (error) {
      failed.push({ productId: id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { processed: all.length, changed, failed };
}

export function breakdownOf(snapshot: ScoreSnapshot | null): ScoreResult | null {
  return snapshot ? (snapshot.breakdown as ScoreResult) : null;
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

/** Everything the analyst may use, with sources and dates. */
export async function buildDossier(productId: string, now = new Date()): Promise<ProductDossier> {
  const today = isoDay(now);
  const { product, input, offers, chosen } = await loadScoreContext(productId, today);
  const score = computeRadarScore(input);
  const price = await latestPriceOf(productId, product.isDemo);
  const priceRow = chosen.find((c) => c.metric === "price")?.rows.at(-1);
  const series: SeriesSummary[] = chosen.map(({ metric, rows }) => ({
    metric,
    points: rows.length,
    from: rows[0].observedOn,
    to: rows[rows.length - 1].observedOn,
    sourceNames: [rows[0].sourceName],
  }));
  const ratings = offers.map((o) => o.rating).filter((v): v is number => v !== null);
  const prices = offers.map((o) => o.priceCents).filter((v): v is number => v !== null && v > 0);
  return {
    product: { id: product.id, name: product.name, category: product.category, isDemo: product.isDemo, riskFlags: product.riskFlags },
    score,
    latestPrice: price
      ? { cents: Math.round(price.value), currency: price.currency ?? "EUR", date: price.observedOn, source: priceRow?.sourceName ?? "Relevé de prix" }
      : null,
    offers: {
      count: offers.length,
      competitors: new Set(offers.map((o) => o.competitorId)).size,
      averageRating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
      medianPriceCents: prices.length ? median(prices) : null,
      latestDate: offers.length ? offers.map((o) => o.observedOn).sort().at(-1)! : null,
      sourceNames: [...new Set(offers.map((o) => o.sourceName))],
    },
    series,
    today,
  };
}

/**
 * Trend radar: every visible product with its trend details and the series
 * used for the trend (same choice as the score: priority metric, then the
 * source with the most points), loaded in two queries.
 */
export async function trendOverview(userId: string, mode: DataMode, now = new Date()) {
  const { rows } = await listProducts(userId, { mode, limit: 200 });
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return [];
  const since = isoDay(new Date(now.getTime() - 200 * 86_400_000));
  const [snapshots, points] = await Promise.all([
    db
      .selectDistinctOn([scoreSnapshots.productId], { productId: scoreSnapshots.productId, breakdown: scoreSnapshots.breakdown })
      .from(scoreSnapshots)
      .where(inArray(scoreSnapshots.productId, ids))
      .orderBy(scoreSnapshots.productId, desc(scoreSnapshots.computedAt)),
    db
      .select({ productId: productMetrics.productId, metric: productMetrics.metric, sourceId: productMetrics.sourceId, date: productMetrics.observedOn, value: productMetrics.value })
      .from(productMetrics)
      .where(
        and(
          inArray(productMetrics.productId, ids),
          inArray(productMetrics.metric, TREND_METRICS),
          eq(productMetrics.isDemo, mode === "demo"),
          gte(productMetrics.observedOn, since),
        ),
      )
      .orderBy(asc(productMetrics.observedOn)),
  ]);
  const trendBy = new Map(snapshots.map((s) => [s.productId, (s.breakdown as ScoreResult).trend]));
  const grouped = new Map<string, Map<MetricKind, Map<string, Point[]>>>();
  for (const p of points) {
    const byMetric = grouped.get(p.productId) ?? new Map<MetricKind, Map<string, Point[]>>();
    const bySource = byMetric.get(p.metric) ?? new Map<string, Point[]>();
    const list = bySource.get(p.sourceId) ?? [];
    list.push({ date: p.date, value: p.value });
    bySource.set(p.sourceId, list);
    byMetric.set(p.metric, bySource);
    grouped.set(p.productId, byMetric);
  }
  return rows.map((r) => {
    const byMetric = grouped.get(r.id);
    const metric = byMetric ? (TREND_METRICS.find((m) => byMetric.has(m)) ?? null) : null;
    const series = metric && byMetric ? [...byMetric.get(metric)!.values()].sort((a, b) => b.length - a.length)[0] : [];
    const trend = trendBy.get(r.id) ?? null;
    return { ...r, metric, series, changeRatio: trend?.changeRatio ?? null, reason: trend?.reason ?? null };
  });
}
