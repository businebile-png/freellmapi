/**
 * Export Center: CSV files and PDF reports. Every export is logged. PDF
 * reports restate the data type (demo or real), the sources with their dates
 * and the limits of the score.
 */
import { desc, eq } from "drizzle-orm";
import { db } from "@/database/client";
import { exportsLog } from "@/database/schema";
import { METRIC_LABELS_FR } from "@/features/analyst/analysis";
import { buildComparisonConclusion, type CompareItem } from "@/features/compare/conclusion";
import { toCsv } from "@/features/import/csv-import";
import { computeRadarScore, CRITERIA, RISK_FLAG_LABELS, type CriterionResult, type ScoreResult } from "@/features/scoring/radar-score";
import { TREND_LABELS, type TrendStatus } from "@/features/trends/trend";
import { BRAND } from "@/config/brand";
import { formatCents, formatDate, formatDateTime, formatNumber, isoDay } from "@/lib/format";
import { PdfWriter } from "@/lib/pdf";
import { getLatestAnalysis } from "@/services/analyst";
import { getProductMetrics, getProductOffers, listProducts, METRIC_UNITS, type ProductListFilters } from "@/services/catalog";
import { listWatchlist } from "@/services/library";
import { breakdownOf, getLatestScore, loadScoreContext } from "@/services/scoring";

type Product = Awaited<ReturnType<typeof loadScoreContext>>["product"];

async function logExport(userId: string, format: "csv" | "pdf", target: string) {
  await db.insert(exportsLog).values({ userId, format, target: target.slice(0, 200) });
}

export async function listExports(userId: string, limit = 20) {
  return db.select().from(exportsLog).where(eq(exportsLog.userId, userId)).orderBy(desc(exportsLog.createdAt)).limit(limit);
}

const trendLabel = (status: string | null) => (status ? TREND_LABELS[status as TrendStatus] : "Non calculée");
const dataLabel = (isDemo: boolean) => (isDemo ? "Démonstration" : "Réelles");

/* ------------------------------------------------------------------- CSV -- */

export async function exportProductsCsv(userId: string, filters: ProductListFilters) {
  const { rows } = await listProducts(userId, { ...filters, limit: 5000, offset: 0 });
  await logExport(userId, "csv", `produits:${filters.mode}`);
  return toCsv(
    ["Produit", "Catégorie", "Score sur 100", "Tendance", "Confiance", "Score plafonné", "Dernier calcul", "Données", "Identifiant"],
    rows.map((r) => [
      r.name,
      r.category,
      r.total ?? "",
      trendLabel(r.trendStatus),
      r.confidence === null || r.confidence === undefined ? "" : `${Math.round(r.confidence * 100)} %`,
      r.capped ? "oui" : "non",
      r.computedAt ? formatDateTime(r.computedAt) : "",
      dataLabel(r.isDemo),
      r.slug,
    ]),
  );
}

export async function exportWatchlistCsv(userId: string) {
  const rows = await listWatchlist(userId);
  await logExport(userId, "csv", "suivi");
  return toCsv(
    ["Rang", "Produit", "Catégorie", "Score sur 100", "Tendance", "Note", "Ajouté le", "Données"],
    rows.map((r, index) => [index + 1, r.name, r.category, r.total ?? "", trendLabel(r.trendStatus), r.note ?? "", formatDate(r.addedAt), dataLabel(r.isDemo)]),
  );
}

export async function exportMetricsCsv(userId: string, product: Product) {
  const metrics = await getProductMetrics(product.id, product.isDemo);
  await logExport(userId, "csv", `releves:${product.slug}`);
  return toCsv(
    ["Indicateur", "Valeur", "Unité", "Date du relevé", "Source", "Fiabilité de la source (1 à 5)", "Données"],
    metrics.map((m) => [
      METRIC_LABELS_FR[m.metric],
      m.metric === "price" ? (m.value / 100).toFixed(2).replace(".", ",") : String(m.value).replace(".", ","),
      m.metric === "price" ? (m.currency ?? "EUR") : METRIC_UNITS[m.metric],
      m.observedOn,
      m.sourceName,
      m.sourceReliability,
      dataLabel(product.isDemo),
    ]),
  );
}

/* ------------------------------------------------------------------- PDF -- */

function explainCriterion(c: CriterionResult): string {
  const parts = [...c.positives, ...c.negatives];
  if (c.missing.length > 0) parts.push(`Manque : ${c.missing.join(", ")}.`);
  return parts.join(" ") || "Pas de commentaire.";
}

function writeScore(pdf: PdfWriter, score: ScoreResult) {
  pdf.text(`Score Radar : ${score.total} sur 100${score.capped ? " (plafonné)" : ""}`, { size: 14, bold: true });
  pdf.text(`Tendance : ${TREND_LABELS[score.trend.status]}. Confiance : ${Math.round(score.confidence * 100)} %. Version de l’algorithme : ${score.version}.`, { tone: "muted" });
  if (score.capReason) pdf.text(score.capReason, { tone: "warning" });
  pdf.spacer(4);
  pdf.table(
    ["Critère", "Points", "Données", "Explication"],
    score.criteria.map((c) => [c.label, `${formatNumber(c.points, 1)} / ${c.max}`, c.sufficient ? "suffisantes" : "insuffisantes", explainCriterion(c)]),
    [0.2, 0.12, 0.15, 0.53],
  );
  if (score.penalties.length > 0) {
    pdf.text("Pénalités appliquées", { bold: true });
    for (const p of score.penalties) pdf.bullet(p);
  }
}

export async function productReportPdf(userId: string, product: Product): Promise<Uint8Array> {
  const now = new Date();
  const { input, metrics } = await loadScoreContext(product.id);
  const snapshot = await getLatestScore(product.id);
  const score = breakdownOf(snapshot) ?? computeRadarScore(input);
  const offers = await getProductOffers(product.id, product.isDemo);
  const analysis = await getLatestAnalysis(userId, product.id);

  const pdf = await PdfWriter.create(`Rapport ${product.name}`, `${BRAND.name}, rapport du ${formatDate(now)}`);
  pdf.title(product.name);
  pdf.text(`${product.category}. Rapport généré le ${formatDateTime(now)}.`, { tone: "muted" });
  if (product.isDemo) pdf.text("DONNÉES DE DÉMONSTRATION : ce rapport ne décrit pas un marché réel.", { bold: true, tone: "warning" });
  if (product.riskFlags.length > 0) pdf.text(`Points de vigilance : ${product.riskFlags.map((f) => RISK_FLAG_LABELS[f]).join(", ")}.`);

  pdf.heading("Score et détail du calcul");
  writeScore(pdf, score);

  pdf.heading("Sources et fraîcheur des données");
  const bySource = new Map<string, { name: string; reliability: number; points: number; last: string }>();
  for (const m of metrics) {
    const s = bySource.get(m.sourceId) ?? { name: m.sourceName, reliability: m.sourceReliability, points: 0, last: m.observedOn };
    s.points += 1;
    if (m.observedOn > s.last) s.last = m.observedOn;
    bySource.set(m.sourceId, s);
  }
  if (bySource.size === 0) pdf.text("Aucun relevé enregistré.", { tone: "muted" });
  else
    pdf.table(
      ["Source", "Fiabilité", "Relevés", "Dernier relevé"],
      [...bySource.values()].map((s) => [s.name, `${s.reliability} / 5`, String(s.points), formatDate(s.last)]),
      [0.46, 0.14, 0.14, 0.26],
    );

  pdf.heading("Offres concurrentes relevées");
  if (offers.length === 0) pdf.text("Aucune offre relevée.", { tone: "muted" });
  else
    pdf.table(
      ["Concurrent", "Offre", "Prix", "Note", "Date", "Source"],
      offers.slice(0, 40).map((o) => [
        o.competitorName,
        o.title,
        o.priceCents === null ? "" : formatCents(o.priceCents, o.currency),
        o.rating === null ? "" : `${formatNumber(o.rating, 1)} / 5`,
        formatDate(o.observedOn),
        o.sourceName,
      ]),
      [0.18, 0.28, 0.13, 0.1, 0.13, 0.18],
    );

  if (analysis) {
    const content = analysis.content;
    pdf.heading(`Analyse du ${formatDateTime(analysis.createdAt)}`);
    pdf.text(content.mode === "generative" ? "Rédaction assistée par IA, vérifiée contre les données." : "Analyse calculée à partir des données, sans IA générative.", { tone: "muted" });
    const section = (label: string, items: string[]) => {
      if (items.length === 0) return;
      pdf.text(label, { bold: true });
      for (const item of items) pdf.bullet(item);
      pdf.spacer(2);
    };
    section("Faits", content.facts.map((f) => `${f.text} (source : ${f.source}, ${formatDate(f.date)})`));
    section("Estimations", content.estimates.map((e) => `${e.text} Méthode : ${e.method}`));
    section("Hypothèses à vérifier", content.hypotheses.map((h) => h.text));
    section("Recommandations", content.recommendations.map((r) => `[${r.priority}] ${r.text}`));
    for (const w of content.warnings) pdf.bullet(w, "warning");
  }

  pdf.heading("Limites");
  pdf.text(
    "Le score Radar aide à décider quels produits étudier. Il ne prédit ni ventes ni rentabilité. Il dépend des données saisies ou importées et de leur fraîcheur ; un score fondé sur trop peu de données est plafonné et signalé.",
  );
  await logExport(userId, "pdf", `rapport:${product.slug}`);
  return pdf.save();
}

export async function comparisonReportPdf(userId: string, compared: { product: Product; score: ScoreResult }[]): Promise<Uint8Array> {
  const now = new Date();
  const items: CompareItem[] = compared.map(({ product, score }) => ({ id: product.id, name: product.name, isDemo: product.isDemo, score }));
  const conclusion = buildComparisonConclusion(items, isoDay(now));
  const pdf = await PdfWriter.create("Comparatif PRODUCT RADAR", `${BRAND.name}, comparatif du ${formatDate(now)}`);
  pdf.title("Comparatif de produits");
  pdf.text(`${compared.length} produits comparés le ${formatDateTime(now)}.`, { tone: "muted" });
  if (compared.some((c) => c.product.isDemo)) pdf.text("DONNÉES DE DÉMONSTRATION : ce comparatif ne décrit pas un marché réel.", { bold: true, tone: "warning" });

  pdf.heading("Scores par critère");
  pdf.table(
    ["Critère", ...compared.map((c) => c.product.name)],
    [
      ["Score total", ...compared.map((c) => `${c.score.total} / 100${c.score.capped ? " (plafonné)" : ""}`)],
      ["Tendance", ...compared.map((c) => TREND_LABELS[c.score.trend.status])],
      ["Confiance", ...compared.map((c) => `${Math.round(c.score.confidence * 100)} %`)],
      ...CRITERIA.map(({ key, label }) => [
        label,
        ...compared.map((c) => {
          const criterion = c.score.criteria.find((x) => x.key === key)!;
          return `${formatNumber(criterion.points, 1)} / ${criterion.max}${criterion.sufficient ? "" : " (données insuffisantes)"}`;
        }),
      ]),
    ],
    [0.22, ...compared.map(() => 0.78 / compared.length)],
  );

  pdf.heading("Conclusion");
  if (conclusion.blocked) pdf.text(conclusion.blocked, { tone: "warning" });
  for (const line of conclusion.lines) pdf.bullet(line);
  await logExport(userId, "pdf", `comparatif:${compared.map((c) => c.product.slug).join(",")}`);
  return pdf.save();
}
