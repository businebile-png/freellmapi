/**
 * Radar opportunity score out of 100 (pure, deterministic, explained).
 *
 * Criteria and maximum points: trend 25, demand 20, competition 20,
 * differentiation 15, data stability 10, commercial risk 10.
 * A criterion without enough data scores 0 and is listed as missing. When
 * fewer than 4 criteria have enough data, the total is capped at 50.
 * The score is a decision aid: it does not predict sales.
 */
import type { MetricKind, RiskFlag } from "@/database/schema";
import { analyzeTrend, coefficientOfVariation, mean, normalizeSeries, TREND_LABELS, type Point, type TrendResult } from "@/features/trends/trend";

export const SCORE_VERSION = "2026.12-1";

export const CRITERIA = [
  { key: "trend", label: "Dynamique de tendance", max: 25 },
  { key: "demand", label: "Demande observée", max: 20 },
  { key: "competition", label: "Concurrence", max: 20 },
  { key: "differentiation", label: "Potentiel de différenciation", max: 15 },
  { key: "stability", label: "Stabilité des données", max: 10 },
  { key: "risk", label: "Risques commerciaux", max: 10 },
] as const;

export type CriterionKey = (typeof CRITERIA)[number]["key"];

export const CAP = { minSufficientCriteria: 4, cappedTotal: 50 } as const;

export const RISK_FLAG_LABELS: Record<RiskFlag, string> = {
  regulated: "Produit réglementé (normes, certification)",
  fragile: "Produit fragile (casse au transport)",
  ip_sensitive: "Risque de propriété intellectuelle (marque, brevet)",
  seasonal: "Vente saisonnière",
  bulky: "Produit volumineux (coût logistique)",
};

const RISK_FLAG_PENALTY: Record<RiskFlag, number> = { regulated: 3, fragile: 2, ip_sensitive: 2, seasonal: 2, bulky: 2 };

/** Priority of the interest series used for the trend. */
export const TREND_METRICS: MetricKind[] = ["search_interest", "demand_index", "wiki_pageviews", "news_volume"];

export type ScoreSource = { id: string; name: string; reliability: number; lastPointDate: string | null };

export type ScoreOffer = {
  competitorId: string;
  priceCents: number | null;
  rating: number | null;
  reviewCount: number | null;
  observedOn: string;
};

export type ScoreInput = {
  series: Partial<Record<MetricKind, Point[]>>;
  sources: ScoreSource[];
  offers: ScoreOffer[];
  riskFlags: RiskFlag[];
  /** Reference day (YYYY-MM-DD) for data freshness. */
  today: string;
};

export type CriterionResult = {
  key: CriterionKey;
  label: string;
  max: number;
  points: number;
  sufficient: boolean;
  positives: string[];
  negatives: string[];
  dataUsed: string[];
  missing: string[];
};

export type ScoreResult = {
  version: string;
  total: number;
  rawTotal: number;
  capped: boolean;
  capReason: string | null;
  confidence: number;
  trendMetric: MetricKind | null;
  trend: TrendResult;
  criteria: CriterionResult[];
  penalties: string[];
};

const DAY = 86_400_000;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round1 = (v: number) => Math.round(v * 10) / 10;
const nf = (v: number, digits = 1) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits }).format(v).replaceAll(" ", " ");
const pct = (ratio: number) => `${ratio >= 0 ? "+" : ""}${nf(ratio * 100, 0)} %`;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

function criterion(key: CriterionKey): CriterionResult {
  const def = CRITERIA.find((c) => c.key === key)!;
  return { key, label: def.label, max: def.max, points: 0, sufficient: false, positives: [], negatives: [], dataUsed: [], missing: [] };
}

export function pickTrendSeries(series: ScoreInput["series"]): { metric: MetricKind | null; points: Point[] } {
  for (const metric of TREND_METRICS) {
    const points = normalizeSeries(series[metric] ?? []);
    if (points.length > 0) return { metric, points };
  }
  return { metric: null, points: [] };
}

function recentAverage(points: Point[], days: number): number | null {
  if (points.length === 0) return null;
  const lastTime = Date.parse(`${points[points.length - 1].date}T00:00:00Z`);
  const recent = points.filter((p) => Date.parse(`${p.date}T00:00:00Z`) > lastTime - days * DAY);
  return mean((recent.length > 0 ? recent : points.slice(-1)).map((p) => p.value));
}

const METRIC_LABELS: Partial<Record<MetricKind, string>> = {
  search_interest: "intérêt de recherche",
  demand_index: "indice de demande",
  wiki_pageviews: "consultations Wikipédia",
  news_volume: "volume d’articles de presse",
};

function scoreTrend(trend: TrendResult, metric: MetricKind | null): CriterionResult {
  const c = criterion("trend");
  if (!metric || trend.status === "insufficient") {
    c.missing.push(`Au moins 8 relevés d’intérêt (recherche, demande ou consultations) répartis sur 4 semaines. ${trend.reason}`);
    return c;
  }
  c.sufficient = true;
  c.dataUsed.push(`${trend.pointCount} relevés de ${METRIC_LABELS[metric] ?? metric} sur ${trend.spanDays} jours`);
  const ratio = trend.changeRatio;
  let points = ratio === null ? 20 : clamp(12.5 + ratio * 25, 0, 25);
  if (trend.status === "emerging") points = Math.min(25, points + 2.5);
  c.points = round1(points);
  const text = `${TREND_LABELS[trend.status]} : ${trend.reason}`;
  if (trend.status === "declining") c.negatives.push(text);
  else if (trend.status === "stable") c.positives.push(text);
  else c.positives.push(text);
  if (ratio !== null && ratio < 0 && trend.status !== "declining") c.negatives.push(`Légère baisse de ${pct(ratio)} entre les deux périodes.`);
  return c;
}

function scoreDemand(series: ScoreInput["series"]): CriterionResult {
  const c = criterion("demand");
  const indexMetric = (["demand_index", "search_interest"] as const).find((m) => (series[m]?.length ?? 0) > 0);
  let base: number | null = null;
  if (indexMetric) {
    const pts = normalizeSeries(series[indexMetric]!);
    const level = clamp(recentAverage(pts, 30)!, 0, 100);
    base = (level / 100) * 20;
    c.dataUsed.push(`${METRIC_LABELS[indexMetric]} : niveau moyen ${nf(level)} sur 100 (30 derniers jours relevés)`);
    (level >= 50 ? c.positives : c.negatives).push(`Niveau de ${METRIC_LABELS[indexMetric]} de ${nf(level)} sur 100.`);
  } else if ((series.wiki_pageviews?.length ?? 0) > 0) {
    const pts = normalizeSeries(series.wiki_pageviews!);
    const avg = Math.max(0, recentAverage(pts, 30)!);
    base = 20 * clamp(Math.log10(avg + 1) / Math.log10(5001), 0, 1);
    c.dataUsed.push(`Consultations Wikipédia : ${nf(avg, 0)} par jour en moyenne (30 derniers jours relevés)`);
    (avg >= 500 ? c.positives : c.negatives).push(`${nf(avg, 0)} consultations par jour de l’article associé.`);
  }

  const reviews = normalizeSeries(series.review_count ?? []);
  let bonus = 0;
  if (reviews.length >= 2) {
    const span = daysBetween(reviews[0].date, reviews[reviews.length - 1].date);
    if (span > 0) {
      const perMonth = Math.max(0, ((reviews[reviews.length - 1].value - reviews[0].value) / span) * 30);
      bonus = clamp((Math.log10(perMonth + 1) / Math.log10(501)) * 4, 0, 4);
      c.dataUsed.push(`Avis clients : ${nf(perMonth, 0)} nouveaux avis par mois`);
      if (perMonth > 0) c.positives.push(`Environ ${nf(perMonth, 0)} nouveaux avis par mois sur la période relevée.`);
    }
  }

  if (base === null && bonus === 0) {
    c.missing.push("Un indice de demande, un intérêt de recherche, des consultations Wikipédia ou l’évolution du nombre d’avis.");
    return c;
  }
  c.sufficient = true;
  c.points = round1(clamp((base ?? 0) + bonus, 0, 20));
  if (base === null) c.missing.push("Aucun indicateur de niveau de demande : seule l’évolution des avis est utilisée.");
  return c;
}

function recentOffers(offers: ScoreOffer[], today: string): ScoreOffer[] {
  return offers.filter((o) => daysBetween(o.observedOn, today) <= 180);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function scoreCompetition(series: ScoreInput["series"], offers: ScoreOffer[]): CriterionResult {
  const c = criterion("competition");
  const countMetric = (["listing_count", "seller_count"] as const).find((m) => (series[m]?.length ?? 0) > 0);
  let n: number | null = null;
  if (countMetric) {
    const pts = normalizeSeries(series[countMetric]!);
    n = Math.round(pts[pts.length - 1].value);
    c.dataUsed.push(`${countMetric === "listing_count" ? "Annonces actives" : "Vendeurs"} : ${nf(n, 0)} au ${pts[pts.length - 1].date}`);
  } else if (offers.length > 0) {
    n = new Set(offers.map((o) => o.competitorId)).size;
    c.dataUsed.push(`${n} concurrent(s) enregistré(s) sur les 180 derniers jours`);
    c.negatives.push("Estimation fondée sur les seuls concurrents enregistrés : le marché peut en compter davantage.");
  }
  if (n === null) {
    c.missing.push("Le nombre d’annonces ou de vendeurs, ou au moins un concurrent enregistré.");
    return c;
  }
  c.sufficient = true;
  const base = n <= 5 ? 20 : n <= 20 ? 16 : n <= 50 ? 12 : n <= 200 ? 8 : n <= 1000 ? 4 : 2;
  (base >= 12 ? c.positives : c.negatives).push(`${nf(n, 0)} offre(s) concurrente(s) identifiée(s).`);

  const reviewCounts = offers.map((o) => o.reviewCount).filter((v): v is number => v !== null);
  let penalty = 0;
  if (reviewCounts.length > 0) {
    const med = median(reviewCounts);
    if (med >= 1000) penalty = 4;
    else if (med >= 300) penalty = 2;
    if (penalty > 0) c.negatives.push(`Concurrents installés : ${nf(med, 0)} avis en valeur médiane.`);
  }
  c.points = round1(clamp(base - penalty, 0, 20));
  return c;
}

function scoreDifferentiation(offers: ScoreOffer[]): CriterionResult {
  const c = criterion("differentiation");
  const ratings = offers.map((o) => o.rating).filter((v): v is number => v !== null);
  const prices = offers.map((o) => o.priceCents).filter((v): v is number => v !== null && v > 0);
  if (ratings.length < 3 && prices.length < 3) {
    c.missing.push("Au moins 3 offres concurrentes avec une note ou un prix (180 derniers jours).");
    return c;
  }
  c.sufficient = true;
  let points = 0;
  if (ratings.length >= 3) {
    const avg = mean(ratings);
    const part = avg <= 3.8 ? 8 : avg <= 4.2 ? 5 : avg <= 4.5 ? 2 : 0;
    points += part;
    c.dataUsed.push(`${ratings.length} notes concurrentes, moyenne ${nf(avg)} sur 5`);
    (part >= 5 ? c.positives : c.negatives).push(
      part >= 5 ? `Note moyenne des concurrents de ${nf(avg)} sur 5 : la qualité perçue peut être améliorée.` : `Concurrents déjà bien notés (${nf(avg)} sur 5).`,
    );
  } else {
    c.missing.push("Notes clients des concurrents (au moins 3).");
  }
  if (prices.length >= 3) {
    const cv = coefficientOfVariation(prices) ?? 0;
    const part = cv >= 0.4 ? 7 : cv >= 0.25 ? 4 : cv >= 0.1 ? 2 : 0;
    points += part;
    c.dataUsed.push(`${prices.length} prix concurrents, dispersion ${nf(cv * 100, 0)} %`);
    (part >= 4 ? c.positives : c.negatives).push(
      part >= 4 ? `Prix concurrents dispersés (${nf(cv * 100, 0)} %) : plusieurs positionnements coexistent.` : `Prix concurrents resserrés (dispersion ${nf(cv * 100, 0)} %).`,
    );
  } else {
    c.missing.push("Prix des concurrents (au moins 3).");
  }
  c.points = round1(clamp(points, 0, 15));
  return c;
}

function scoreStability(input: ScoreInput): CriterionResult {
  const c = criterion("stability");
  const withData = input.sources.filter((s) => s.lastPointDate !== null);
  if (withData.length === 0) {
    c.missing.push("Au moins une source de données identifiée avec des relevés.");
    return c;
  }
  c.sufficient = true;
  const sourcePoints = withData.length >= 3 ? 4 : withData.length === 2 ? 3 : 1;
  const avgReliability = mean(withData.map((s) => clamp(s.reliability, 1, 5)));
  const reliabilityPoints = ((avgReliability - 1) / 4) * 3;
  const latest = withData.map((s) => s.lastPointDate!).sort().at(-1)!;
  const age = daysBetween(latest, input.today);
  const freshness = age <= 14 ? 3 : age <= 45 ? 1.5 : 0;
  c.points = round1(clamp(sourcePoints + reliabilityPoints + freshness, 0, 10));
  c.dataUsed.push(`${withData.length} source(s), fiabilité moyenne ${nf(avgReliability)} sur 5, dernier relevé il y a ${age} jour(s)`);
  if (withData.length >= 2) c.positives.push(`${withData.length} sources indépendantes.`);
  else c.negatives.push("Une seule source : les données ne peuvent pas être recoupées.");
  if (freshness === 0) c.negatives.push(`Données anciennes : dernier relevé il y a ${age} jours.`);
  return c;
}

function scoreRisk(input: ScoreInput, trend: TrendResult): CriterionResult {
  const c = criterion("risk");
  const prices = normalizeSeries(input.series.price ?? []);
  const hasTrend = trend.status !== "insufficient";
  if (!hasTrend && prices.length < 2) {
    c.missing.push("Une tendance exploitable ou au moins deux relevés de prix pour évaluer les risques.");
    return c;
  }
  c.sufficient = true;
  let points = 10;
  for (const flag of input.riskFlags) {
    points -= RISK_FLAG_PENALTY[flag];
    c.negatives.push(RISK_FLAG_LABELS[flag]);
  }
  if (trend.status === "declining") {
    points -= 3;
    c.negatives.push("Tendance en baisse.");
  }
  if (trend.volatility !== null && trend.volatility > 0.5) {
    points -= 2;
    c.negatives.push(`Forte variabilité de l’intérêt (${nf(trend.volatility * 100, 0)} %) : saisonnalité possible.`);
  }
  if (prices.length >= 2) {
    const cv = coefficientOfVariation(prices.map((p) => p.value)) ?? 0;
    c.dataUsed.push(`${prices.length} relevés de prix, variation ${nf(cv * 100, 0)} %`);
    if (cv > 0.3) {
      points -= 2;
      c.negatives.push(`Prix instable (variation de ${nf(cv * 100, 0)} %).`);
    }
  }
  if (hasTrend) c.dataUsed.push("Variabilité de la série d’intérêt");
  if (c.negatives.length === 0) c.positives.push("Aucun risque identifié dans les données disponibles.");
  c.points = round1(clamp(points, 0, 10));
  return c;
}

export function computeRadarScore(input: ScoreInput): ScoreResult {
  const { metric, points } = pickTrendSeries(input.series);
  const trend = analyzeTrend(points);
  const offers = recentOffers(input.offers, input.today);
  const criteria = [
    scoreTrend(trend, metric),
    scoreDemand(input.series),
    scoreCompetition(input.series, offers),
    scoreDifferentiation(offers),
    scoreStability(input),
    scoreRisk(input, trend),
  ];

  const rawTotal = Math.round(criteria.reduce((sum, c) => sum + c.points, 0));
  const sufficientCount = criteria.filter((c) => c.sufficient).length;
  const capped = sufficientCount < CAP.minSufficientCriteria && rawTotal > CAP.cappedTotal;
  const penalties = criteria
    .filter((c) => !c.sufficient)
    .map((c) => `${c.label} : données insuffisantes, 0 sur ${c.max}.`);
  const capReason =
    sufficientCount < CAP.minSufficientCriteria
      ? `Moins de ${CAP.minSufficientCriteria} critères sur 6 disposent de données suffisantes : le score est plafonné à ${CAP.cappedTotal}.`
      : null;
  if (capReason) penalties.push(capReason);

  return {
    version: SCORE_VERSION,
    total: capped ? CAP.cappedTotal : rawTotal,
    rawTotal,
    capped,
    capReason,
    confidence: criteria.filter((c) => c.sufficient).reduce((sum, c) => sum + c.max, 0) / 100,
    trendMetric: metric,
    trend,
    criteria,
    penalties,
  };
}

export function scoreBand(total: number): { label: string; tone: "positive" | "accent" | "warning" | "danger" } {
  if (total >= 70) return { label: "Opportunité à étudier en priorité", tone: "positive" };
  if (total >= 50) return { label: "Opportunité à approfondir", tone: "accent" };
  if (total >= 30) return { label: "Signaux faibles", tone: "warning" };
  return { label: "Peu favorable en l’état", tone: "danger" };
}
