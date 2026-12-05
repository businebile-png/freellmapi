/**
 * Connector registry and refresh. Connectors write into a shared catalogue
 * source each (never demo data), then the product scores are recalculated.
 * Failures are recorded on the source (last status and error) and reported.
 */
import { and, asc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "@/database/client";
import { dataSources, productMetrics, products } from "@/database/schema";
import { latestPriceOf, type MetricPoint } from "@/services/catalog";
import { evaluatePriceAlerts } from "@/services/alerts";
import { collectEbayListings, EBAY_SOURCE, ebayConfigured } from "@/services/connectors/ebay";
import { ConnectorError } from "@/services/connectors/http";
import { collectWikipediaPageviews, WIKIPEDIA_SOURCE } from "@/services/connectors/wikipedia";
import { recomputeScore } from "@/services/scoring";

type Product = typeof products.$inferSelect;

export type ConnectorKey = "wikipedia_pageviews" | "ebay_browse";

export type ConnectorDefinition = {
  key: ConnectorKey;
  label: string;
  description: string;
  productField: string;
  source: typeof WIKIPEDIA_SOURCE | typeof EBAY_SOURCE;
  missingConfiguration: () => string | null;
  applicable: (product: Product) => boolean;
  collect: (product: Product, today: Date) => Promise<MetricPoint[]>;
};

export const CONNECTORS: ConnectorDefinition[] = [
  {
    key: "wikipedia_pageviews",
    label: "Consultations Wikipédia",
    description: "Nombre moyen de consultations quotidiennes de l’article lié au produit, par blocs de 7 jours sur environ 4 mois.",
    productField: "Article Wikipédia (fr:Titre)",
    source: WIKIPEDIA_SOURCE,
    missingConfiguration: () => null,
    applicable: (p) => Boolean(p.wikipediaArticle),
    collect: (p, today) => collectWikipediaPageviews(p.wikipediaArticle!, today),
  },
  {
    key: "ebay_browse",
    label: "Annonces eBay",
    description: "Nombre d’annonces actives correspondant à la requête et prix médian de la première page de résultats.",
    productField: "Requête de recherche",
    source: EBAY_SOURCE,
    missingConfiguration: () => (ebayConfigured() ? null : "EBAY_CLIENT_ID et EBAY_CLIENT_SECRET ne sont pas configurés."),
    applicable: (p) => Boolean(p.searchQuery),
    collect: (p, today) => collectEbayListings(p.searchQuery!, today),
  },
];

export async function ensureConnectorSource(definition: ConnectorDefinition) {
  const [existing] = await db
    .select()
    .from(dataSources)
    .where(and(eq(dataSources.connector, definition.key), isNull(dataSources.ownerId), eq(dataSources.isDemo, false)));
  if (existing) return existing;
  const [row] = await db
    .insert(dataSources)
    .values({ ...definition.source, connector: definition.key, ownerId: null, isDemo: false })
    .returning();
  return row;
}

async function writePoints(product: Product, sourceId: string, points: MetricPoint[]) {
  if (points.length === 0) return;
  const now = new Date();
  await db
    .insert(productMetrics)
    .values(
      points.map((p) => ({
        productId: product.id,
        sourceId,
        metric: p.metric,
        value: p.value,
        currency: p.metric === "price" ? (p.currency ?? "EUR") : null,
        observedOn: p.observedOn,
        isDemo: false,
        createdBy: null,
        collectedAt: now,
      })),
    )
    .onConflictDoUpdate({
      target: [productMetrics.productId, productMetrics.sourceId, productMetrics.metric, productMetrics.observedOn],
      set: { value: sql`excluded.value`, currency: sql`excluded.currency`, collectedAt: now },
    });
}

export type ConnectorOutcome = { connector: ConnectorKey; status: "ok" | "error" | "skipped"; points: number; message?: string };

export async function refreshProduct(product: Product, today = new Date()): Promise<ConnectorOutcome[]> {
  if (product.isDemo) return [];
  const outcomes: ConnectorOutcome[] = [];
  const priceBefore = await latestPriceOf(product.id, false);
  for (const connector of CONNECTORS) {
    if (!connector.applicable(product)) continue;
    const missing = connector.missingConfiguration();
    if (missing) {
      outcomes.push({ connector: connector.key, status: "skipped", points: 0, message: missing });
      continue;
    }
    const source = await ensureConnectorSource(connector);
    try {
      const points = await connector.collect(product, today);
      await writePoints(product, source.id, points);
      await db
        .update(dataSources)
        .set({ lastCollectedAt: new Date(), lastRefreshedAt: new Date(), lastStatus: "ok", lastError: null })
        .where(eq(dataSources.id, source.id));
      outcomes.push({ connector: connector.key, status: "ok", points: points.length });
    } catch (error) {
      const message = error instanceof ConnectorError ? error.message : "Erreur inattendue du connecteur.";
      await db
        .update(dataSources)
        .set({ lastRefreshedAt: new Date(), lastStatus: "error", lastError: `${product.name} : ${message}`.slice(0, 500) })
        .where(eq(dataSources.id, source.id));
      outcomes.push({ connector: connector.key, status: "error", points: 0, message });
    }
  }
  if (outcomes.some((o) => o.status === "ok" && o.points > 0)) {
    const priceAfter = await latestPriceOf(product.id, false);
    await recomputeScore(product.id);
    await evaluatePriceAlerts(product, priceBefore, priceAfter);
  }
  return outcomes;
}

/** Scheduled refresh of every real product that has a connector field. */
export async function refreshAllConnectors(limit = 300) {
  const candidates = await db
    .select()
    .from(products)
    .where(and(eq(products.isDemo, false), or(isNotNull(products.wikipediaArticle), isNotNull(products.searchQuery))))
    .orderBy(asc(products.updatedAt))
    .limit(limit);
  let ok = 0;
  let errors = 0;
  let skipped = 0;
  const failures: { product: string; connector: string; message: string }[] = [];
  for (const product of candidates) {
    for (const outcome of await refreshProduct(product)) {
      if (outcome.status === "ok") ok += 1;
      else if (outcome.status === "skipped") skipped += 1;
      else {
        errors += 1;
        if (failures.length < 20) failures.push({ product: product.name, connector: outcome.connector, message: outcome.message ?? "" });
      }
    }
  }
  return { products: candidates.length, ok, errors, skipped, failures };
}

export async function connectorStatuses() {
  const sources = await db.select().from(dataSources).where(and(isNotNull(dataSources.connector), isNull(dataSources.ownerId)));
  return CONNECTORS.map((c) => ({
    key: c.key,
    label: c.label,
    description: c.description,
    productField: c.productField,
    termsUrl: c.source.termsUrl,
    missingConfiguration: c.missingConfiguration(),
    source: sources.find((s) => s.connector === c.key) ?? null,
  }));
}
