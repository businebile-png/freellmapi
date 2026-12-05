/**
 * Trend classification of a time series (pure, deterministic).
 *
 * Rules (documented in documentation/SCORING.md):
 * - at least 8 observations spread over at least 28 days, otherwise
 *   "insufficient";
 * - the recent window (up to 90 days, half the span at most) is compared with
 *   the window just before it; each window needs 3 observations;
 * - change >= +15 %: growing; <= -15 %: declining; otherwise stable;
 * - emerging: change >= +50 % from a low base (previous average at most 25 %
 *   of the series maximum).
 */
export type Point = { date: string; value: number };

export type TrendStatus = "emerging" | "growing" | "stable" | "declining" | "insufficient";

export type TrendWindow = { from: string; to: string; average: number; points: number };

export type TrendResult = {
  status: TrendStatus;
  changeRatio: number | null;
  recent: TrendWindow | null;
  previous: TrendWindow | null;
  volatility: number | null;
  pointCount: number;
  spanDays: number;
  reason: string;
};

export const TREND_RULES = {
  minPoints: 8,
  minSpanDays: 28,
  minPointsPerWindow: 3,
  maxWindowDays: 90,
  growing: 0.15,
  declining: -0.15,
  emergingGrowth: 0.5,
  emergingBaseShare: 0.25,
} as const;

export const TREND_LABELS: Record<TrendStatus, string> = {
  emerging: "Émergent",
  growing: "En progression",
  stable: "Stable",
  declining: "En baisse",
  insufficient: "Données insuffisantes",
};

const DAY = 86_400_000;
const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const frDate = (date: string) => {
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
};
const pct = (ratio: number) =>
  `${ratio >= 0 ? "+" : ""}${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(ratio * 100)} %`;

export const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

export function coefficientOfVariation(values: number[]): number | null {
  if (values.length < 2) return null;
  const m = mean(values);
  if (m === 0) return null;
  const variance = values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance) / Math.abs(m);
}

/** Sorts by date, drops invalid points and averages same-day duplicates. */
export function normalizeSeries(points: Point[]): Point[] {
  const byDay = new Map<string, number[]>();
  for (const p of points) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date) || !Number.isFinite(p.value) || Number.isNaN(toTime(p.date))) continue;
    const list = byDay.get(p.date) ?? [];
    list.push(p.value);
    byDay.set(p.date, list);
  }
  return [...byDay.entries()]
    .map(([date, values]) => ({ date, value: mean(values) }))
    .sort((a, b) => toTime(a.date) - toTime(b.date));
}

function insufficient(pointCount: number, spanDays: number, reason: string): TrendResult {
  return { status: "insufficient", changeRatio: null, recent: null, previous: null, volatility: null, pointCount, spanDays, reason };
}

export function analyzeTrend(raw: Point[]): TrendResult {
  const series = normalizeSeries(raw);
  const pointCount = series.length;
  if (pointCount === 0) return insufficient(0, 0, "Aucun relevé disponible.");

  const first = toTime(series[0].date);
  const last = toTime(series[pointCount - 1].date);
  const spanDays = Math.round((last - first) / DAY);

  if (pointCount < TREND_RULES.minPoints || spanDays < TREND_RULES.minSpanDays) {
    return insufficient(
      pointCount,
      spanDays,
      `${pointCount} relevé(s) sur ${spanDays} jour(s) : il faut au moins ${TREND_RULES.minPoints} relevés répartis sur ${TREND_RULES.minSpanDays} jours.`,
    );
  }

  const windowDays = Math.min(TREND_RULES.maxWindowDays, Math.floor(spanDays / 2));
  const recentStart = last - windowDays * DAY;
  const previousStart = last - 2 * windowDays * DAY;
  const recentPts = series.filter((p) => toTime(p.date) > recentStart);
  const previousPts = series.filter((p) => toTime(p.date) > previousStart && toTime(p.date) <= recentStart);

  if (recentPts.length < TREND_RULES.minPointsPerWindow || previousPts.length < TREND_RULES.minPointsPerWindow) {
    return insufficient(pointCount, spanDays, "Relevés trop irréguliers pour comparer deux périodes de même durée.");
  }

  const window = (pts: Point[]): TrendWindow => ({
    from: pts[0].date,
    to: pts[pts.length - 1].date,
    average: mean(pts.map((p) => p.value)),
    points: pts.length,
  });
  const recent = window(recentPts);
  const previous = window(previousPts);
  const used = [...previousPts, ...recentPts].map((p) => p.value);
  const volatility = coefficientOfVariation(used);
  const max = Math.max(...series.map((p) => p.value));

  let changeRatio: number | null = previous.average > 0 ? (recent.average - previous.average) / previous.average : null;
  let status: TrendStatus;
  if (changeRatio === null) {
    status = recent.average > 0 ? "emerging" : "stable";
    changeRatio = recent.average > 0 ? null : 0;
  } else if (changeRatio >= TREND_RULES.emergingGrowth && previous.average <= TREND_RULES.emergingBaseShare * max) {
    status = "emerging";
  } else if (changeRatio >= TREND_RULES.growing) {
    status = "growing";
  } else if (changeRatio <= TREND_RULES.declining) {
    status = "declining";
  } else {
    status = "stable";
  }

  const fmt = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
  const reason =
    `Moyenne de ${fmt(recent.average)} du ${frDate(recent.from)} au ${frDate(recent.to)}, ` +
    `contre ${fmt(previous.average)} du ${frDate(previous.from)} au ${frDate(previous.to)}` +
    (changeRatio === null ? " (base nulle)." : ` (${pct(changeRatio)}).`);

  return { status, changeRatio, recent, previous, volatility, pointCount, spanDays, reason };
}
