import { describe, expect, it } from "vitest";
import { buildDeterministicAnalysis, extractNumbers, filterUnsupportedNumbers, type ProductDossier } from "@/features/analyst/analysis";
import { buildComparisonConclusion, validateComparison } from "@/features/compare/conclusion";
import {
  csvSafeCell,
  parseCsvText,
  parseDateFlexible,
  parseNumberFr,
  toCsv,
  validateMetricRows,
  validateOfferRows,
  validateProductRows,
} from "@/features/import/csv-import";
import { computeRadarScore } from "@/features/scoring/radar-score";

const emptyScore = computeRadarScore({ series: {}, sources: [], offers: [], riskFlags: [], today: "2026-04-30" });

const dossier: ProductDossier = {
  product: { id: "p1", name: "Gourde isotherme", category: "Sport", isDemo: true, riskFlags: ["fragile"] },
  score: emptyScore,
  latestPrice: { cents: 2490, currency: "EUR", date: "2026-04-20", source: "Relevé manuel" },
  offers: { count: 0, competitors: 0, averageRating: null, medianPriceCents: null, latestDate: null, sourceNames: [] },
  series: [],
  today: "2026-04-30",
};

describe("AI analyst (deterministic mode)", () => {
  it("separates facts, estimates, hypotheses and recommendations", () => {
    const a = buildDeterministicAnalysis(dossier, new Date("2026-04-30T10:00:00Z"));
    expect(a.mode).toBe("deterministic");
    expect(a.facts.find((f) => f.text.includes("24,90"))?.source).toBe("Relevé manuel");
    expect(a.estimates.some((e) => e.text.startsWith("Score d’opportunité : 0 sur 100"))).toBe(true);
    expect(a.hypotheses.length).toBeGreaterThan(0);
    expect(a.recommendations.some((r) => r.text.includes("coût d’achat"))).toBe(true);
    expect(a.warnings).toContain("Données de démonstration : cette analyse ne décrit pas un marché réel.");
  });

  it("only uses numbers present in the dossier", () => {
    const a = buildDeterministicAnalysis(dossier);
    const reference = JSON.stringify(dossier) + " 24,90 0 100 60 45 50 4 6 8 28";
    const texts = [...a.facts, ...a.estimates, ...a.hypotheses, ...a.recommendations].map((x) => x.text);
    expect(filterUnsupportedNumbers(texts, reference).rejected).toBe(0);
  });

  it("rejects generated statements with numbers absent from the data", () => {
    expect(extractNumbers("Prix 1 234,50 € et 12 avis")).toEqual([1234.5, 12]);
    expect(extractNumbers("entre 3 et 180 jours")).toEqual([3, 180]);
    const result = filterUnsupportedNumbers(["Ventes estimées : 500 par mois", "Note moyenne 4,1"], "note moyenne 4,1 sur 5");
    expect(result).toEqual({ kept: ["Note moyenne 4,1"], rejected: 1 });
  });
});

describe("comparator", () => {
  const item = (id: string, isDemo: boolean) => ({ id, name: id, isDemo, score: emptyScore });
  it("never mixes demonstration and real products", () => {
    expect(validateComparison([item("a", true), item("b", false)])).toMatch(/jamais comparées/);
  });
  it("accepts 2 to 5 products", () => {
    expect(validateComparison([item("a", false)])).not.toBeNull();
    expect(validateComparison([1, 2, 3, 4, 5, 6].map((n) => item(String(n), false)))).not.toBeNull();
    expect(validateComparison([item("a", false), item("b", false)])).toBeNull();
  });
  it("ends with a no-prediction statement", () => {
    const c = buildComparisonConclusion([item("a", false), item("b", false)], "2026-04-30");
    expect(c.blocked).toBeNull();
    expect(c.lines.at(-1)).toContain("ne prédit pas de ventes");
  });
});

describe("CSV import", () => {
  it("parses French numbers and dates strictly", () => {
    expect(parseNumberFr("1 234,56")).toBe(1234.56);
    expect(parseNumberFr("")).toBeNull();
    expect(parseNumberFr("abc")).toBeNaN();
    expect(parseDateFlexible("05/03/2026", new Date("2026-12-01"))).toBe("2026-03-05");
    expect(parseDateFlexible("2026-02-30", new Date("2026-12-01"))).toBeNull();
    expect(parseDateFlexible("2027-01-01", new Date("2026-12-01"))).toBeNull();
  });

  it("maps French headers and reports errors per line", () => {
    const { rows } = parseCsvText("Produit;Métrique;Valeur;Date\ngourde;intérêt recherche;55;2026-03-01\ngourde;prix;24,90;01/03/2026\ngourde;inconnu;3;2026-03-01\ngourde;interet_recherche;150;2026-03-01");
    const result = validateMetricRows(rows, new Date("2026-12-01"));
    expect(result.valid).toHaveLength(2);
    expect(result.valid[1]).toMatchObject({ metric: "price", value: 2490, currency: "EUR" });
    expect(result.errors.map((e) => e.row)).toEqual([4, 5]);
  });

  it("validates products and competitor offers", () => {
    const products = validateProductRows([
      { name: "Gourde", category: "Sport", risk_flags: "fragile|saisonnier" },
      { name: "", category: "Sport" },
      { name: "Lampe", category: "Maison", risk_flags: "explosif" },
    ]);
    expect(products.valid[0].riskFlags).toEqual(["fragile", "seasonal"]);
    expect(products.errors).toHaveLength(2);
    const offers = validateOfferRows([
      { product: "gourde", competitor: "Boutique A", price: "19,90", rating: "4,2", reviews: "120", date: "2026-03-01", url: "javascript:alert(1)" },
      { product: "gourde", competitor: "Boutique B", price: "21", rating: "6", date: "2026-03-01" },
      { product: "gourde", competitor: "Boutique C", price: "18,5", rating: "3,9", reviews: "40", date: "2026-03-01" },
    ], new Date("2026-12-01"));
    expect(offers.valid).toHaveLength(1);
    expect(offers.valid[0]).toMatchObject({ priceCents: 1850, rating: 3.9, reviewCount: 40 });
    expect(offers.errors).toHaveLength(2);
  });

  it("neutralises formulas in exported cells", () => {
    expect(csvSafeCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvSafeCell("-5")).toBe("'-5");
    expect(toCsv(["a"], [["@x"]])).toContain("'@x");
  });
});
