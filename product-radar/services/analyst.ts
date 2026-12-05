/**
 * AI Product Analyst.
 *
 * The deterministic analysis (features/analyst/analysis.ts) is always
 * computed. When ANTHROPIC_API_KEY and AI_MODEL are both set, the Claude API
 * is asked to write estimates, hypotheses and recommendations from a fact
 * sheet built from the stored data. Generated statements are then checked:
 * any statement containing a number absent from the fact sheet is dropped.
 * Facts always come from the data itself, never from the model. If the API
 * fails, refuses or returns nothing usable, the deterministic analysis is
 * kept and the reason is shown.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/database/client";
import { aiAnalyses } from "@/database/schema";
import {
  buildDeterministicAnalysis,
  filterUnsupportedNumbers,
  METRIC_LABELS_FR,
  type AnalysisContent,
  type ProductDossier,
} from "@/features/analyst/analysis";
import { RISK_FLAG_LABELS } from "@/features/scoring/radar-score";
import { TREND_LABELS } from "@/features/trends/trend";
import { aiGenerativeConfig } from "@/lib/env";
import { formatCents, formatNumber } from "@/lib/format";
import { enforceRateLimit } from "@/services/rate-limit";
import { buildDossier } from "@/services/scoring";

/** Generative analyses allowed per user and per day (cost control). */
export const GENERATIVE_DAILY_LIMIT = 20;

const GeneratedSchema = z.object({
  estimates: z.array(z.object({ text: z.string(), method: z.string() })),
  hypotheses: z.array(z.object({ text: z.string() })),
  recommendations: z.array(z.object({ text: z.string(), priority: z.enum(["haute", "moyenne", "basse"]) })),
});
type Generated = z.infer<typeof GeneratedSchema>;

const SYSTEM_PROMPT = `Tu es l'analyste produit de PRODUCT RADAR, un outil qui aide des vendeurs en ligne à décider quels produits étudier.
Tu reçois une fiche de données sur un produit. Tu rédiges en français des estimations, des hypothèses et des recommandations.

Règles :
- Appuie-toi uniquement sur la fiche. N'invente ni chiffre, ni source, ni date, ni concurrent. Chaque nombre que tu écris doit figurer tel quel dans la fiche ; si un calcul te semble utile, décris-le sans donner de résultat chiffré nouveau.
- Estimations : déductions tirées des données, avec la méthode en une phrase.
- Hypothèses : pistes au conditionnel, à vérifier par l'utilisateur.
- Recommandations : prochaines actions d'étude concrètes (vérifier une source, compléter une donnée, tester une offre), avec une priorité haute, moyenne ou basse.
- Ne prédis jamais de ventes, de chiffre d'affaires ni de marge.
- Quand une donnée manque, dis-le et recommande de la compléter plutôt que de combler le manque.
- Trois à cinq éléments par rubrique au maximum, phrases courtes, ton neutre, sans formule publicitaire.`;

const frDate = (iso: string) => iso.split("-").reverse().join("/");

/** The fact sheet sent to the model; it is also the reference for the number check. */
export function buildFactSheet(dossier: ProductDossier, deterministic: AnalysisContent): string {
  const { product, score } = dossier;
  const lines: string[] = [
    `Produit : ${product.name}`,
    `Catégorie : ${product.category}`,
    `Données arrêtées au : ${frDate(dossier.today)}`,
    product.isDemo ? "Nature des données : démonstration (marché fictif)" : "Nature des données : réelles, saisies ou importées par l'utilisateur",
    `Score Radar : ${score.total} sur 100${score.capped ? ` (plafonné, score brut ${score.rawTotal} sur 100)` : ""}`,
    `Tendance : ${TREND_LABELS[score.trend.status]}`,
    `Confiance du score : ${formatNumber(Math.round(score.confidence * 100))} %`,
    "Détail du score :",
    ...score.criteria.map(
      (c) =>
        `- ${c.label} : ${formatNumber(c.points, 1)} sur ${c.max}${c.sufficient ? "" : " (données insuffisantes)"}. ${[...c.positives, ...c.negatives].join(" ")}${c.missing.length ? ` Manque : ${c.missing.join(", ")}.` : ""}`,
    ),
  ];
  if (score.penalties.length) lines.push(`Pénalités : ${score.penalties.join(" ; ")}`);
  if (product.riskFlags.length) lines.push(`Points de vigilance : ${product.riskFlags.map((f) => RISK_FLAG_LABELS[f]).join(", ")}`);
  if (dossier.series.length) {
    lines.push("Séries de données :");
    for (const s of dossier.series) {
      lines.push(`- ${METRIC_LABELS_FR[s.metric]} : ${s.points} relevés du ${frDate(s.from)} au ${frDate(s.to)} (source : ${s.sourceNames.join(", ")})`);
    }
  } else lines.push("Séries de données : aucune");
  if (dossier.latestPrice) {
    lines.push(`Dernier prix relevé : ${formatCents(dossier.latestPrice.cents, dossier.latestPrice.currency)} le ${frDate(dossier.latestPrice.date)} (source : ${dossier.latestPrice.source})`);
  }
  const o = dossier.offers;
  lines.push(
    o.count === 0
      ? "Offres concurrentes : aucune relevée"
      : `Offres concurrentes : ${o.count} offres de ${o.competitors} concurrents${o.medianPriceCents !== null ? `, prix médian ${formatCents(o.medianPriceCents)}` : ""}${o.averageRating !== null ? `, note moyenne ${formatNumber(o.averageRating, 1)} sur 5` : ""}${o.latestDate ? `, dernier relevé le ${frDate(o.latestDate)}` : ""}`,
  );
  lines.push("Estimations déjà calculées :");
  for (const e of deterministic.estimates) lines.push(`- ${e.text}`);
  return lines.join("\n");
}

type GenerativeOutcome = { ok: true; data: Generated } | { ok: false; reason: string };

async function callModel(apiKey: string, model: string, factSheet: string): Promise<GenerativeOutcome> {
  const client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 2 });
  try {
    const response = await client.messages.parse({
      model,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: `Fiche de données :\n\n${factSheet}` }],
      output_config: { format: zodOutputFormat(GeneratedSchema) },
    });
    if (response.stop_reason === "refusal") return { ok: false, reason: "Le modèle a décliné la demande." };
    if (response.stop_reason === "max_tokens") return { ok: false, reason: "Réponse du modèle incomplète." };
    if (!response.parsed_output) return { ok: false, reason: "Réponse du modèle illisible." };
    return { ok: true, data: response.parsed_output };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      return { ok: false, reason: "Clé d’API refusée par le service d’IA." };
    }
    if (error instanceof Anthropic.NotFoundError) return { ok: false, reason: "Modèle d’IA introuvable : vérifiez AI_MODEL." };
    if (error instanceof Anthropic.BadRequestError) return { ok: false, reason: "Requête refusée par le service d’IA (paramètres non pris en charge par ce modèle)." };
    if (error instanceof Anthropic.RateLimitError) return { ok: false, reason: "Quota du service d’IA atteint, réessayez plus tard." };
    if (error instanceof Anthropic.APIConnectionError) return { ok: false, reason: "Service d’IA injoignable." };
    if (error instanceof Anthropic.APIError) return { ok: false, reason: `Erreur du service d’IA (${error.status ?? "sans code"}).` };
    return { ok: false, reason: "Réponse du modèle inexploitable." };
  }
}

/** Merges generated statements into the deterministic analysis after the number check. */
export function mergeGenerated(deterministic: AnalysisContent, generated: Generated, factSheet: string): AnalysisContent {
  const check = <T extends { text: string }>(items: T[], extra: (item: T) => string = () => "") => {
    const kept: T[] = [];
    let rejected = 0;
    for (const item of items.slice(0, 6)) {
      const text = item.text.trim();
      if (!text) continue;
      const result = filterUnsupportedNumbers([`${text} ${extra(item)}`], factSheet);
      if (result.kept.length === 1) kept.push({ ...item, text });
      else rejected += 1;
    }
    return { kept, rejected };
  };
  const estimates = check(generated.estimates, (e) => e.method);
  const hypotheses = check(generated.hypotheses);
  const recommendations = check(generated.recommendations);
  const rejected = estimates.rejected + hypotheses.rejected + recommendations.rejected;
  const warnings = [
    "Estimations, hypothèses et recommandations rédigées avec une IA à partir des données ci-dessus : vérifiez-les avant d’agir.",
    ...deterministic.warnings,
  ];
  if (rejected > 0) warnings.push(`${rejected} énoncé(s) généré(s) écarté(s) car ils citaient des chiffres absents des données.`);
  return {
    ...deterministic,
    mode: "generative",
    estimates: [...deterministic.estimates, ...estimates.kept.map((e) => ({ text: e.text, method: e.method.trim() || "Déduction à partir des données." }))],
    hypotheses: hypotheses.kept.length ? hypotheses.kept.map((h) => ({ text: h.text })) : deterministic.hypotheses,
    recommendations: recommendations.kept.length ? recommendations.kept : deterministic.recommendations,
    warnings,
  };
}

export function generativeAvailable(): boolean {
  return aiGenerativeConfig() !== null;
}

/** Runs and stores an analysis for a product the user can see. */
export async function runAnalysis(userId: string, productId: string, options: { generative?: boolean } = {}) {
  const now = new Date();
  const dossier = await buildDossier(productId, now);
  const deterministic = buildDeterministicAnalysis(dossier, now);
  let content = deterministic;
  let model: string | null = null;
  const config = aiGenerativeConfig();
  if (options.generative && config) {
    await enforceRateLimit(`ai:${userId}`, GENERATIVE_DAILY_LIMIT, 86_400, `Limite de ${GENERATIVE_DAILY_LIMIT} analyses rédigées par IA par jour atteinte. L’analyse calculée reste disponible.`);
    const factSheet = buildFactSheet(dossier, deterministic);
    const outcome = await callModel(config.apiKey, config.model, factSheet);
    if (outcome.ok) {
      content = mergeGenerated(deterministic, outcome.data, factSheet);
      model = config.model;
    } else {
      content = { ...deterministic, warnings: [`Rédaction par IA indisponible : ${outcome.reason} Analyse calculée affichée.`, ...deterministic.warnings] };
    }
  }
  const [row] = await db.insert(aiAnalyses).values({ userId, productId, mode: content.mode, model, content }).returning();
  return { ...row, content: row.content as AnalysisContent };
}

export async function getLatestAnalysis(userId: string, productId: string) {
  const [row] = await db
    .select()
    .from(aiAnalyses)
    .where(and(eq(aiAnalyses.userId, userId), eq(aiAnalyses.productId, productId)))
    .orderBy(desc(aiAnalyses.createdAt))
    .limit(1);
  return row ? { ...row, content: row.content as AnalysisContent } : null;
}

export async function listAnalyses(userId: string, limit = 20) {
  return db
    .select({ id: aiAnalyses.id, productId: aiAnalyses.productId, mode: aiAnalyses.mode, createdAt: aiAnalyses.createdAt })
    .from(aiAnalyses)
    .where(eq(aiAnalyses.userId, userId))
    .orderBy(desc(aiAnalyses.createdAt))
    .limit(limit);
}
