import { describe, expect, it } from "vitest";
import { analyzeTrend, normalizeSeries, type Point } from "@/features/trends/trend";
import { CAP, computeRadarScore, CRITERIA, type ScoreInput } from "@/features/scoring/radar-score";

/** Weekly points from a start date with a value generator. */
function weekly(start: string, weeks: number, value: (i: number) => number): Point[] {
  const t0 = Date.parse(`${start}T00:00:00Z`);
  return Array.from({ length: weeks }, (_, i) => ({
    date: new Date(t0 + i * 7 * 86_400_000).toISOString().slice(0, 10),
    value: value(i),
  }));
}

describe("trend classification", () => {
  it("reports insufficient data below 8 points or 28 days", () => {
    expect(analyzeTrend(weekly("2026-01-05", 5, () => 10)).status).toBe("insufficient");
    expect(analyzeTrend([]).status).toBe("insufficient");
  });

  it("detects growth, decline and stability with the period compared", () => {
    const growing = analyzeTrend(weekly("2026-01-05", 16, (i) => (i < 8 ? 40 : 52)));
    expect(growing.status).toBe("growing");
    expect(growing.changeRatio).toBeCloseTo(0.3, 5);
    expect(growing.recent?.points).toBeGreaterThanOrEqual(3);
    expect(growing.reason).toContain("+30");

    expect(analyzeTrend(weekly("2026-01-05", 16, (i) => (i < 8 ? 50 : 35))).status).toBe("declining");
    expect(analyzeTrend(weekly("2026-01-05", 16, (i) => 50 + (i % 2)))).toMatchObject({ status: "stable" });
  });

  it("flags an emerging trend only from a low base", () => {
    const emerging = analyzeTrend(weekly("2026-01-05", 16, (i) => (i < 8 ? 10 : i < 12 ? 30 : 60)));
    expect(emerging.status).toBe("emerging");
    const highBase = analyzeTrend(weekly("2026-01-05", 16, (i) => (i < 8 ? 60 : 95)));
    expect(highBase.status).toBe("growing");
  });

  it("drops invalid points and averages duplicates of the same day", () => {
    const series = normalizeSeries([
      { date: "2026-02-01", value: 10 },
      { date: "2026-02-01", value: 20 },
      { date: "not-a-date", value: 5 },
      { date: "2026-01-01", value: Number.NaN },
    ]);
    expect(series).toEqual([{ date: "2026-02-01", value: 15 }]);
  });
});

const base: ScoreInput = { series: {}, sources: [], offers: [], riskFlags: [], today: "2026-04-30" };

describe("radar score", () => {
  it("gives 0 points and lists missing data when nothing is known", () => {
    const score = computeRadarScore(base);
    expect(score.total).toBe(0);
    expect(score.criteria.every((c) => !c.sufficient && c.points === 0)).toBe(true);
    expect(score.penalties.length).toBe(CRITERIA.length + 1);
    expect(score.confidence).toBe(0);
  });

  it("keeps each criterion within its maximum and the total at 100 at most", () => {
    const score = computeRadarScore({
      ...base,
      series: {
        search_interest: weekly("2026-01-05", 16, (i) => (i < 8 ? 20 : 95)),
        listing_count: [{ date: "2026-04-20", value: 3 }],
        price: weekly("2026-01-05", 16, () => 2490),
      },
      sources: [
        { id: "a", name: "A", reliability: 5, lastPointDate: "2026-04-20" },
        { id: "b", name: "B", reliability: 5, lastPointDate: "2026-04-20" },
        { id: "c", name: "C", reliability: 5, lastPointDate: "2026-04-20" },
      ],
      offers: [
        { competitorId: "x", priceCents: 1000, rating: 3.2, reviewCount: 10, observedOn: "2026-04-01" },
        { competitorId: "y", priceCents: 3000, rating: 3.5, reviewCount: 20, observedOn: "2026-04-01" },
        { competitorId: "z", priceCents: 5000, rating: 3.6, reviewCount: 5, observedOn: "2026-04-01" },
      ],
    });
    for (const c of score.criteria) {
      expect(c.points).toBeGreaterThanOrEqual(0);
      expect(c.points).toBeLessThanOrEqual(c.max);
    }
    expect(score.total).toBeLessThanOrEqual(100);
    expect(score.total).toBeGreaterThan(80);
    expect(score.capped).toBe(false);
    expect(score.confidence).toBe(1);
  });

  it("caps the total when fewer than 4 criteria have enough data", () => {
    const score = computeRadarScore({
      ...base,
      // Trend, demand and risk only: no identified source, no competition data.
      series: { search_interest: weekly("2026-01-05", 16, (i) => (i < 8 ? 10 : 100)) },
      sources: [],
    });
    const sufficient = score.criteria.filter((c) => c.sufficient).length;
    expect(sufficient).toBe(3);
    expect(sufficient).toBeLessThan(CAP.minSufficientCriteria);
    expect(score.rawTotal).toBeGreaterThan(CAP.cappedTotal);
    expect(score.total).toBe(CAP.cappedTotal);
    expect(score.capped).toBe(true);
    expect(score.capReason).toContain("plafonné");
  });

  it("is deterministic and penalises declared risks", () => {
    const input: ScoreInput = {
      ...base,
      series: { search_interest: weekly("2026-01-05", 16, () => 50), price: [{ date: "2026-04-01", value: 1000 }, { date: "2026-04-20", value: 1000 }] },
      sources: [{ id: "a", name: "A", reliability: 3, lastPointDate: "2026-04-20" }],
    };
    expect(computeRadarScore(input)).toEqual(computeRadarScore(input));
    const risky = computeRadarScore({ ...input, riskFlags: ["regulated", "fragile"] });
    const riskOf = (s: ReturnType<typeof computeRadarScore>) => s.criteria.find((c) => c.key === "risk")!.points;
    expect(riskOf(risky)).toBe(riskOf(computeRadarScore(input)) - 5);
  });

  it("ignores competitor offers older than 180 days", () => {
    const score = computeRadarScore({
      ...base,
      offers: [{ competitorId: "x", priceCents: 1000, rating: 4, reviewCount: 1, observedOn: "2025-01-01" }],
    });
    expect(score.criteria.find((c) => c.key === "competition")!.sufficient).toBe(false);
  });
});
