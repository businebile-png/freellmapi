import { describe, expect, it } from "vitest";
import { buildDeterministicAnalysis, type ProductDossier } from "@/features/analyst/analysis";
import { computeRadarScore } from "@/features/scoring/radar-score";
import { winAnsiSafe } from "@/lib/pdf";
import { buildFactSheet, mergeGenerated } from "@/services/analyst";

function dossier(): ProductDossier {
  const today = "2026-12-01";
  const points = Array.from({ length: 10 }, (_, i) => ({ date: `2026-${String(9 + Math.floor(i / 4)).padStart(2, "0")}-${String(1 + (i % 4) * 7).padStart(2, "0")}`, value: 30 + i * 3 }));
  const score = computeRadarScore({ series: { search_interest: points }, sources: [{ id: "s", name: "Saisie manuelle", reliability: 3, lastPointDate: "2026-11-22" }], offers: [], riskFlags: [], today });
  return {
    product: { id: "p", name: "Gourde", category: "Sport", isDemo: false, riskFlags: [] },
    score,
    latestPrice: { cents: 2490, currency: "EUR", date: "2026-11-20", source: "Saisie manuelle" },
    offers: { count: 0, competitors: 0, averageRating: null, medianPriceCents: null, latestDate: null, sourceNames: [] },
    series: [{ metric: "search_interest", points: 10, from: "2026-09-01", to: "2026-11-22", sourceNames: ["Saisie manuelle"] }],
    today,
  };
}

describe("generative analyst safeguards", () => {
  it("drops generated statements quoting numbers absent from the fact sheet", () => {
    const d = dossier();
    const base = buildDeterministicAnalysis(d, new Date("2026-12-01T10:00:00Z"));
    const sheet = buildFactSheet(d, base);
    expect(sheet).toContain("24,90");
    const merged = mergeGenerated(
      base,
      {
        estimates: [{ text: "Le prix relevé de 24,90 € sert de point de comparaison.", method: "Lecture du dernier relevé." }],
        hypotheses: [{ text: "Le produit pourrait vendre 1 200 unités par mois." }, { text: "La hausse de l’intérêt pourrait être saisonnière." }],
        recommendations: [{ text: "Relever les prix de trois concurrents.", priority: "haute" }],
      },
      sheet,
    );
    expect(merged.mode).toBe("generative");
    expect(merged.facts).toEqual(base.facts);
    expect(merged.hypotheses.map((h) => h.text)).toEqual(["La hausse de l’intérêt pourrait être saisonnière."]);
    expect(merged.estimates.some((e) => e.text.includes("24,90"))).toBe(true);
    expect(merged.warnings.some((w) => w.includes("1 énoncé"))).toBe(true);
  });

  it("keeps the deterministic sections when every generated item is rejected", () => {
    const d = dossier();
    const base = buildDeterministicAnalysis(d, new Date("2026-12-01T10:00:00Z"));
    const merged = mergeGenerated(base, { estimates: [], hypotheses: [{ text: "Marge estimée à 37 %." }], recommendations: [] }, buildFactSheet(d, base));
    expect(merged.hypotheses).toEqual(base.hypotheses);
    expect(merged.recommendations).toEqual(base.recommendations);
  });
});

describe("PDF text encoding", () => {
  it("maps characters outside WinAnsi", () => {
    expect(winAnsiSafe("19,99 € ≥ 50 → ok")).toBe("19,99 € >= 50 -> ok");
    expect(winAnsiSafe("Prix ’élevé’ œuvre")).toBe("Prix ’élevé’ œuvre");
    expect(winAnsiSafe("emoji 🙂")).toBe("emoji ?");
  });
});
