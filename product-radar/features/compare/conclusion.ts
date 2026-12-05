/**
 * Automatic conclusion of the comparator (up to 5 products). Rule-based: it
 * only restates the scores and the data gaps, and never predicts sales.
 */
import type { ScoreResult } from "@/features/scoring/radar-score";

export const MAX_COMPARED = 5;

export type CompareItem = { id: string; name: string; isDemo: boolean; score: ScoreResult | null };

export type ComparisonConclusion = { blocked: string | null; lines: string[] };

const BEST_LABELS: Record<string, string> = {
  trend: "Meilleure dynamique de tendance",
  demand: "Demande la plus forte",
  competition: "Concurrence la plus favorable",
  differentiation: "Plus fort potentiel de différenciation",
  stability: "Données les plus solides",
  risk: "Risques les plus faibles",
};

export function validateComparison(items: CompareItem[]): string | null {
  if (items.length < 2) return "Sélectionnez au moins deux produits à comparer.";
  if (items.length > MAX_COMPARED) return `Le comparateur accepte ${MAX_COMPARED} produits au maximum.`;
  const demo = items.filter((i) => i.isDemo).length;
  if (demo > 0 && demo < items.length) {
    return "Les données de démonstration ne sont jamais comparées à des données réelles. Comparez séparément les produits de démonstration et les vôtres.";
  }
  return null;
}

export function buildComparisonConclusion(items: CompareItem[], today: string): ComparisonConclusion {
  const blocked = validateComparison(items);
  if (blocked) return { blocked, lines: [] };

  const lines: string[] = [];
  const scored = items.filter((i): i is CompareItem & { score: ScoreResult } => i.score !== null).sort((a, b) => b.score.total - a.score.total);
  const unscored = items.filter((i) => i.score === null);

  if (scored.length === 0) {
    lines.push("Aucun des produits sélectionnés n’a encore de score : ajoutez des données pour pouvoir les comparer.");
  } else {
    const [first, second] = scored;
    if (second && first.score.total - second.score.total <= 3) {
      lines.push(
        `${first.name} (${first.score.total} sur 100) et ${second.name} (${second.score.total} sur 100) sont au coude à coude : un écart de ${first.score.total - second.score.total} point(s) n’est pas significatif.`,
      );
    } else {
      lines.push(`Sur les données disponibles, ${first.name} obtient le score le plus élevé (${first.score.total} sur 100).`);
    }

    for (const key of Object.keys(BEST_LABELS)) {
      const candidates = scored
        .map((i) => ({ name: i.name, c: i.score.criteria.find((c) => c.key === key)! }))
        .filter((x) => x.c.sufficient);
      if (candidates.length < 2) continue;
      const best = Math.max(...candidates.map((x) => x.c.points));
      const winners = candidates.filter((x) => x.c.points === best).map((x) => x.name);
      if (winners.length < candidates.length) lines.push(`${BEST_LABELS[key]} : ${winners.join(", ")}.`);
    }

    for (const item of scored) {
      const gaps = item.score.criteria.filter((c) => !c.sufficient).map((c) => c.label.toLowerCase());
      if (gaps.length > 0) lines.push(`${item.name} : données insuffisantes pour ${gaps.join(", ")}.`);
      if (item.score.capped) lines.push(`${item.name} : score plafonné à 50 faute de données suffisantes.`);
    }
  }
  if (unscored.length > 0) lines.push(`Sans score pour l’instant : ${unscored.map((i) => i.name).join(", ")}.`);
  if (items.every((i) => i.isDemo)) lines.push("Comparatif réalisé sur des données de démonstration.");
  lines.push(`Ce comparatif ne prédit pas de ventes : il compare les données disponibles au ${today.split("-").reverse().join("/")}.`);
  return { blocked: null, lines };
}
