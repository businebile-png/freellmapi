/**
 * Demonstration catalogue. Every row is flagged is_demo and attached to a
 * dedicated "demo" source: the figures are generated and describe no real
 * market. The demo set is shown in its own view and never mixed with real
 * data (filters, comparisons, imports and connectors all check the flag).
 */
import { eq } from "drizzle-orm";
import { db } from "@/database/client";
import { competitorOffers, competitors, dataSources, productMetrics, products, type RiskFlag } from "@/database/schema";
import { isoDay } from "@/lib/format";
import { audit, type AuditActor } from "@/services/audit";
import { slugify } from "@/services/catalog";
import { recomputeScore } from "@/services/scoring";

type Shape = "emerging" | "growing" | "stable" | "declining" | "sparse";

type DemoProduct = {
  name: string;
  category: string;
  description: string;
  shape: Shape;
  base: number;
  priceCents: number;
  riskFlags: RiskFlag[];
  offers: number;
};

const DEMO_PRODUCTS: DemoProduct[] = [
  { name: "Gourde isotherme 750 ml", category: "Sport et plein air", description: "Bouteille inox double paroi.", shape: "growing", base: 38, priceCents: 2490, riskFlags: [], offers: 5 },
  { name: "Tapis de yoga en liège", category: "Sport et plein air", description: "Tapis naturel antidérapant.", shape: "emerging", base: 6, priceCents: 4990, riskFlags: ["bulky"], offers: 3 },
  { name: "Lampe de bureau LED pliable", category: "Maison", description: "Lampe à intensité réglable.", shape: "stable", base: 52, priceCents: 3290, riskFlags: ["regulated"], offers: 6 },
  { name: "Organiseur de câbles magnétique", category: "High-tech", description: "Clips magnétiques pour bureau.", shape: "growing", base: 21, priceCents: 1290, riskFlags: [], offers: 4 },
  { name: "Diffuseur d’huiles essentielles", category: "Bien-être", description: "Diffuseur à ultrasons.", shape: "declining", base: 64, priceCents: 2990, riskFlags: ["regulated", "fragile"], offers: 6 },
  { name: "Support de téléphone pour vélo", category: "Sport et plein air", description: "Fixation guidon universelle.", shape: "stable", base: 44, priceCents: 1890, riskFlags: ["seasonal"], offers: 5 },
  { name: "Bocaux de conservation en verre", category: "Cuisine", description: "Lot de bocaux à fermeture mécanique.", shape: "declining", base: 47, priceCents: 2190, riskFlags: ["fragile", "seasonal"], offers: 4 },
  { name: "Mini imprimante thermique portable", category: "High-tech", description: "Imprimante sans encre pour étiquettes.", shape: "emerging", base: 5, priceCents: 3990, riskFlags: ["ip_sensitive"], offers: 2 },
  { name: "Coussin ergonomique d’assise", category: "Maison", description: "Mousse à mémoire de forme.", shape: "stable", base: 33, priceCents: 2790, riskFlags: [], offers: 5 },
  { name: "Brosse de toilettage pour animaux", category: "Animaux", description: "Brosse autonettoyante.", shape: "growing", base: 26, priceCents: 1490, riskFlags: [], offers: 4 },
  { name: "Jeu de cartes éducatif", category: "Jeux et loisirs", description: "Cartes d’apprentissage pour enfants.", shape: "sparse", base: 18, priceCents: 1590, riskFlags: ["regulated"], offers: 1 },
  { name: "Fauteuil suspendu en rotin", category: "Maison", description: "Fauteuil d’intérieur à suspendre.", shape: "declining", base: 29, priceCents: 18900, riskFlags: ["bulky", "fragile"], offers: 3 },
];

const DEMO_COMPETITORS = ["Boutique Alpha", "Maison Nova", "Comptoir Delta", "Atelier Sigma", "Marché Orion", "Studio Vega"];

/** Deterministic pseudo-random generator, so the demo set is reproducible. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function interestAt(shape: Shape, base: number, progress: number): number {
  switch (shape) {
    case "emerging":
      return base + 60 * progress ** 2.2;
    case "growing":
      return base * (1 + 0.6 * progress);
    case "declining":
      return base * (1 - 0.45 * progress);
    default:
      return base;
  }
}

export async function purgeDemoData(actor: AuditActor = null) {
  const deletedProducts = await db.delete(products).where(eq(products.isDemo, true)).returning({ id: products.id });
  await db.delete(competitors).where(eq(competitors.isDemo, true));
  await db.delete(dataSources).where(eq(dataSources.isDemo, true));
  await audit(actor, "demo.purged", { type: "demo" }, { products: deletedProducts.length });
  return deletedProducts.length;
}

export async function seedDemoData(actor: AuditActor = null, now = new Date()) {
  await purgeDemoData(actor);
  const random = mulberry32(20261205);
  const day = (offset: number) => isoDay(new Date(now.getTime() - offset * 86_400_000));

  const [source] = await db
    .insert(dataSources)
    .values({
      name: "Jeu de démonstration PRODUCT RADAR",
      kind: "demo",
      url: null,
      termsNotes: "Données fictives générées pour la démonstration. Elles ne décrivent aucun marché réel.",
      reliability: 3,
      isDemo: true,
      ownerId: null,
      lastCollectedAt: now,
      lastRefreshedAt: now,
      lastStatus: "ok",
    })
    .returning();
  const competitorRows = await db
    .insert(competitors)
    .values(DEMO_COMPETITORS.map((name) => ({ name, ownerId: null, isDemo: true, notes: "Concurrent fictif (démonstration)." })))
    .returning();

  for (const spec of DEMO_PRODUCTS) {
    const [product] = await db
      .insert(products)
      .values({
        slug: slugify(spec.name),
        name: spec.name,
        category: spec.category,
        description: spec.description,
        riskFlags: spec.riskFlags,
        isDemo: true,
        ownerId: null,
      })
      .returning();

    const weeks = spec.shape === "sparse" ? 4 : 26;
    const metricRows: (typeof productMetrics.$inferInsert)[] = [];
    for (let w = weeks - 1; w >= 0; w -= 1) {
      const progress = (weeks - 1 - w) / Math.max(1, weeks - 1);
      const noise = 1 + (random() - 0.5) * 0.12;
      const value = Math.max(1, Math.min(100, Math.round(interestAt(spec.shape, spec.base, progress) * noise)));
      metricRows.push({ productId: product.id, sourceId: source.id, metric: "search_interest", value, observedOn: day(3 + w * 7), isDemo: true });
    }
    for (let i = 0; i < (spec.shape === "sparse" ? 1 : 5); i += 1) {
      const drift = 1 + (random() - 0.5) * 0.08;
      metricRows.push({
        productId: product.id,
        sourceId: source.id,
        metric: "price",
        value: Math.round(spec.priceCents * drift),
        currency: "EUR",
        observedOn: day(3 + i * 35),
        isDemo: true,
      });
    }
    await db.insert(productMetrics).values(metricRows);

    const offerRows: (typeof competitorOffers.$inferInsert)[] = [];
    for (let i = 0; i < spec.offers; i += 1) {
      const competitor = competitorRows[(i + spec.name.length) % competitorRows.length];
      offerRows.push({
        productId: product.id,
        competitorId: competitor.id,
        sourceId: source.id,
        title: `${spec.name} (${competitor.name})`,
        priceCents: Math.round(spec.priceCents * (0.8 + random() * 0.45)),
        currency: "EUR",
        rating: Math.round((3.6 + random() * 1.2) * 10) / 10,
        reviewCount: Math.round(10 + random() * 1800),
        observedOn: day(3 + Math.floor(random() * 20)),
        isDemo: true,
      });
    }
    if (offerRows.length) await db.insert(competitorOffers).values(offerRows);
    await recomputeScore(product.id, now);
  }
  await audit(actor, "demo.seeded", { type: "demo" }, { products: DEMO_PRODUCTS.length });
  return DEMO_PRODUCTS.length;
}
