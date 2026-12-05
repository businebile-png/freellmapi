/**
 * AI Product Analyst, deterministic part. Builds an analysis that keeps four
 * kinds of statements apart: facts (with source and date), estimates (with
 * their method), hypotheses (conditional) and recommendations. Every number
 * comes from the stored data or from a documented calculation.
 */
import type { MetricKind, RiskFlag } from "@/database/schema";
import { RISK_FLAG_LABELS, type ScoreResult } from "@/features/scoring/radar-score";
import { TREND_LABELS } from "@/features/trends/trend";

export type AnalysisFact = { text: string; source: string; date: string };
export type AnalysisEstimate = { text: string; method: string };
export type AnalysisRecommendation = { text: string; priority: "haute" | "moyenne" | "basse" };

export type AnalysisContent = {
  generatedAt: string;
  mode: "deterministic" | "generative";
  facts: AnalysisFact[];
  estimates: AnalysisEstimate[];
  hypotheses: { text: string }[];
  recommendations: AnalysisRecommendation[];
  warnings: string[];
};

export type SeriesSummary = { metric: MetricKind; points: number; from: string; to: string; sourceNames: string[] };

export type ProductDossier = {
  product: { id: string; name: string; category: string; isDemo: boolean; riskFlags: RiskFlag[] };
  score: ScoreResult;
  latestPrice: { cents: number; currency: string; date: string; source: string } | null;
  offers: {
    count: number;
    competitors: number;
    averageRating: number | null;
    medianPriceCents: number | null;
    latestDate: string | null;
    sourceNames: string[];
  };
  series: SeriesSummary[];
  today: string;
};

export const METRIC_LABELS_FR: Record<MetricKind, string> = {
  search_interest: "intérêt de recherche",
  demand_index: "indice de demande",
  wiki_pageviews: "consultations Wikipédia",
  news_volume: "volume d’articles de presse",
  price: "prix",
  review_count: "nombre d’avis",
  rating: "note moyenne",
  seller_count: "nombre de vendeurs",
  listing_count: "nombre d’annonces",
};

const nf = (v: number, digits = 1) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits }).format(v).replaceAll(" ", " ");
const euros = (cents: number, currency = "EUR") =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency, minimumFractionDigits: 2 }).format(cents / 100).replaceAll(" ", " ");
const frDate = (iso: string) => iso.split("-").reverse().join("/");

export function buildDeterministicAnalysis(dossier: ProductDossier, now = new Date()): AnalysisContent {
  const { score, product } = dossier;
  const facts: AnalysisFact[] = [];
  const estimates: AnalysisEstimate[] = [];
  const hypotheses: { text: string }[] = [];
  const recommendations: AnalysisRecommendation[] = [];
  const warnings: string[] = [];

  for (const s of dossier.series) {
    facts.push({
      text: `${s.points} relevé(s) de ${METRIC_LABELS_FR[s.metric]} du ${frDate(s.from)} au ${frDate(s.to)}.`,
      source: s.sourceNames.join(", "),
      date: s.to,
    });
  }
  if (dossier.latestPrice) {
    facts.push({
      text: `Dernier prix relevé : ${euros(dossier.latestPrice.cents, dossier.latestPrice.currency)}.`,
      source: dossier.latestPrice.source,
      date: dossier.latestPrice.date,
    });
  }
  if (dossier.offers.count > 0) {
    const parts = [`${dossier.offers.count} offre(s) de ${dossier.offers.competitors} concurrent(s) enregistrée(s)`];
    if (dossier.offers.averageRating !== null) parts.push(`note moyenne ${nf(dossier.offers.averageRating)} sur 5`);
    if (dossier.offers.medianPriceCents !== null) parts.push(`prix médian ${euros(dossier.offers.medianPriceCents)}`);
    facts.push({ text: `${parts.join(", ")}.`, source: dossier.offers.sourceNames.join(", "), date: dossier.offers.latestDate ?? dossier.today });
  }
  if (product.riskFlags.length > 0) {
    facts.push({
      text: `Risques déclarés : ${product.riskFlags.map((f) => RISK_FLAG_LABELS[f].toLowerCase()).join(" ; ")}.`,
      source: "Saisie sur la fiche produit",
      date: dossier.today,
    });
  }

  const trend = score.trend;
  if (trend.status !== "insufficient" && score.trendMetric) {
    estimates.push({
      text: `${TREND_LABELS[trend.status]} : ${trend.reason}`,
      method: `Comparaison des moyennes de ${METRIC_LABELS_FR[score.trendMetric]} sur deux périodes consécutives de même durée.`,
    });
  }
  estimates.push({
    text: `Score d’opportunité : ${score.total} sur 100, données suffisantes pour ${nf(score.confidence * 100, 0)} % des points.`,
    method: `Algorithme Radar version ${score.version} : six critères notés à partir des données enregistrées ; une donnée absente ne rapporte aucun point.`,
  });
  if (dossier.latestPrice && dossier.offers.medianPriceCents) {
    const gap = (dossier.latestPrice.cents - dossier.offers.medianPriceCents) / dossier.offers.medianPriceCents;
    estimates.push({
      text: `Le dernier prix relevé est ${gap >= 0 ? "supérieur" : "inférieur"} de ${nf(Math.abs(gap) * 100, 0)} % au prix médian des concurrents.`,
      method: "Écart relatif entre le dernier prix relevé et le prix médian des offres concurrentes.",
    });
  }

  const byKey = Object.fromEntries(score.criteria.map((c) => [c.key, c]));
  if (trend.status === "growing" || trend.status === "emerging") {
    hypotheses.push({ text: "Si la progression observée se poursuit, l’intérêt pour ce produit pourrait continuer d’augmenter. Rien n’indique qu’elle se poursuivra : surveillez les prochains relevés." });
  }
  if (trend.status === "declining") {
    hypotheses.push({ text: "La baisse observée pourrait traduire un essoufflement ou un effet saisonnier ; une série plus longue permettrait de trancher." });
  }
  if (trend.volatility !== null && trend.volatility > 0.5) {
    hypotheses.push({ text: "La forte variabilité des relevés pourrait refléter une saisonnalité : comparez les mêmes mois d’une année sur l’autre." });
  }
  const competition = byKey.competition;
  if (competition?.sufficient && competition.points >= 16) {
    hypotheses.push({ text: "Le faible nombre d’offres identifiées pourrait signaler un marché peu exploité, ou une demande encore faible : les deux sont à vérifier." });
  } else if (competition?.sufficient && competition.points <= 8) {
    hypotheses.push({ text: "Le nombre élevé d’offres laisse supposer une concurrence par les prix : une différenciation claire serait probablement nécessaire." });
  }
  const differentiation = byKey.differentiation;
  if (differentiation?.sufficient && differentiation.positives.length > 0) {
    hypotheses.push({ text: "Les notes ou les prix des concurrents laissent de la place à une offre mieux positionnée, à confirmer par la lecture des avis clients." });
  }
  if (hypotheses.length === 0) {
    hypotheses.push({ text: "Les données disponibles ne permettent pas encore de formuler une hypothèse solide." });
  }

  for (const c of score.criteria.filter((item) => !item.sufficient)) {
    recommendations.push({
      text: `Compléter le critère « ${c.label} » : ${c.missing.join(" ")}`,
      priority: ["trend", "demand", "competition"].includes(c.key) ? "haute" : "moyenne",
    });
  }
  recommendations.push({
    text: "Vérifier votre coût d’achat, la livraison et les frais de vente : PRODUCT RADAR ne dispose pas de ces données et ne calcule pas de marge.",
    priority: "haute",
  });
  if (byKey.stability?.negatives.some((n) => n.startsWith("Données anciennes"))) {
    recommendations.push({ text: "Actualiser les relevés : les plus récents datent de plus de 45 jours.", priority: "haute" });
  }
  if (competition?.negatives.some((n) => n.startsWith("Estimation fondée"))) {
    recommendations.push({ text: "Recenser d’autres concurrents ou importer un nombre d’annonces depuis une source autorisée.", priority: "moyenne" });
  }
  if (score.total >= 50) {
    recommendations.push({ text: "Ajouter le produit à votre liste de suivi pour être alerté des changements de prix ou de tendance.", priority: "moyenne" });
  }
  recommendations.push({ text: "Comparer ce produit avec des alternatives de la même catégorie dans le comparateur.", priority: "basse" });

  if (product.isDemo) warnings.push("Données de démonstration : cette analyse ne décrit pas un marché réel.");
  if (score.capReason) warnings.push(score.capReason);
  if (score.confidence < 0.6) warnings.push("Confiance limitée : moins de 60 % des points reposent sur des données suffisantes.");
  warnings.push("Cette analyse aide à décider quoi étudier ; elle ne prédit pas de ventes.");

  return { generatedAt: now.toISOString(), mode: "deterministic", facts, estimates, hypotheses, recommendations, warnings };
}

/**
 * Numbers written in a text, normalised ("1 234,5" -> 1234.5). Thousands
 * groups are only recognised with no-break spaces (as written by Intl); plain
 * spaces separate distinct numbers, which keeps the check strict.
 */
export function extractNumbers(text: string): number[] {
  const matches = text.match(/\d{1,3}(?:[  ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g) ?? [];
  return matches
    .map((raw) => Number(raw.replace(/[  ]/g, "").replace(",", ".")))
    .filter((n) => Number.isFinite(n));
}

/**
 * Keeps only the generated statements whose numbers all appear in the
 * reference material. Returns the kept texts and the number of rejected ones.
 */
export function filterUnsupportedNumbers(texts: string[], reference: string): { kept: string[]; rejected: number } {
  const allowed = new Set(extractNumbers(reference).map((n) => n.toString()));
  const kept: string[] = [];
  let rejected = 0;
  for (const text of texts) {
    const unknown = extractNumbers(text).filter((n) => !allowed.has(n.toString()));
    if (unknown.length === 0) kept.push(text);
    else rejected += 1;
  }
  return { kept, rejected };
}
