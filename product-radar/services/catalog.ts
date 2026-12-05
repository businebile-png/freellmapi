/**
 * Data engine: products, sources, metric series, competitors and offers.
 *
 * Visibility: a user sees the shared catalogue (owner_id null) and the rows
 * they own. Only the owner edits a private row; only an administrator edits
 * the shared catalogue. Demo rows only ever reference demo rows.
 */
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db, type Executor } from "@/database/client";
import {
  competitorOffers,
  competitors,
  dataSources,
  METRIC_KINDS,
  productMetrics,
  products,
  RISK_FLAGS,
  scoreSnapshots,
  SOURCE_KINDS,
  type MetricKind,
  type UserRole,
} from "@/database/schema";
import type { TrendStatus } from "@/features/trends/trend";
import { audit } from "@/services/audit";

export type Actor = { id: string; role: UserRole };

export class AccessError extends Error {
  constructor(message = "Action non autorisée.") {
    super(message);
    this.name = "AccessError";
  }
}

export class NotFoundError extends Error {
  constructor(message = "Élément introuvable.") {
    super(message);
    this.name = "NotFoundError";
  }
}

export type DataMode = "real" | "demo";

export function slugify(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "produit"}-${randomBytes(3).toString("hex")}`;
}

const visibleTo = (userId: string) => or(isNull(products.ownerId), eq(products.ownerId, userId));

export function canEdit(actor: Actor, ownerId: string | null): boolean {
  return ownerId === null ? actor.role === "admin" : ownerId === actor.id;
}

/* -------------------------------------------------------------- products -- */

export const productInputSchema = z.object({
  name: z.string().trim().min(2, "Nom trop court.").max(160, "Nom trop long."),
  category: z.string().trim().min(2, "Catégorie trop courte.").max(80, "Catégorie trop longue."),
  description: z.string().trim().max(2000, "Description trop longue.").optional().transform((v) => v || null),
  searchQuery: z.string().trim().max(200).optional().transform((v) => v || null),
  wikipediaArticle: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || /^[a-z]{2,3}:.+$/.test(v), "Format attendu : langue:Titre, par exemple fr:Gourde."),
  riskFlags: z.array(z.enum(RISK_FLAGS)).default([]),
});
export type ProductInput = z.input<typeof productInputSchema>;

export type ProductListFilters = {
  q?: string;
  category?: string;
  trend?: TrendStatus;
  minScore?: number;
  sort?: "score" | "name" | "recent";
  mode: DataMode;
  limit?: number;
  offset?: number;
};

const latestScores = () =>
  db
    .selectDistinctOn([scoreSnapshots.productId], {
      productId: scoreSnapshots.productId,
      total: scoreSnapshots.total,
      trendStatus: scoreSnapshots.trendStatus,
      confidence: scoreSnapshots.confidence,
      capped: scoreSnapshots.capped,
      computedAt: scoreSnapshots.computedAt,
    })
    .from(scoreSnapshots)
    .orderBy(scoreSnapshots.productId, desc(scoreSnapshots.computedAt))
    .as("latest_score");

export async function listProducts(userId: string, filters: ProductListFilters) {
  const ls = latestScores();
  const conditions: SQL[] = [visibleTo(userId)!, eq(products.isDemo, filters.mode === "demo")];
  if (filters.q) conditions.push(or(ilike(products.name, `%${filters.q}%`), ilike(products.category, `%${filters.q}%`))!);
  if (filters.category) conditions.push(eq(products.category, filters.category));
  if (filters.trend) conditions.push(eq(ls.trendStatus, filters.trend));
  if (filters.minScore !== undefined) conditions.push(sql`${ls.total} >= ${filters.minScore}`);

  const order =
    filters.sort === "name"
      ? [asc(products.name)]
      : filters.sort === "recent"
        ? [desc(products.updatedAt)]
        : [sql`${ls.total} desc nulls last`, asc(products.name)];

  const rows = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      category: products.category,
      isDemo: products.isDemo,
      ownerId: products.ownerId,
      updatedAt: products.updatedAt,
      total: ls.total,
      trendStatus: ls.trendStatus,
      confidence: ls.confidence,
      capped: ls.capped,
      computedAt: ls.computedAt,
    })
    .from(products)
    .leftJoin(ls, eq(ls.productId, products.id))
    .where(and(...conditions))
    .orderBy(...order)
    .limit(filters.limit ?? 50)
    .offset(filters.offset ?? 0);

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(products)
    .leftJoin(ls, eq(ls.productId, products.id))
    .where(and(...conditions));

  return { rows, count };
}

export async function listCategories(userId: string, mode: DataMode): Promise<string[]> {
  const rows = await db
    .selectDistinct({ category: products.category })
    .from(products)
    .where(and(visibleTo(userId), eq(products.isDemo, mode === "demo")))
    .orderBy(asc(products.category));
  return rows.map((r) => r.category);
}

export async function getVisibleProduct(userId: string, slug: string) {
  const [row] = await db.select().from(products).where(and(eq(products.slug, slug), visibleTo(userId)));
  return row ?? null;
}

export async function getVisibleProductsByIds(userId: string, ids: string[]) {
  if (ids.length === 0) return [];
  return db.select().from(products).where(and(inArray(products.id, ids), visibleTo(userId)));
}

export async function getProductForEdit(actor: Actor, productId: string, executor: Executor = db) {
  const [row] = await executor.select().from(products).where(eq(products.id, productId));
  if (!row) throw new NotFoundError("Produit introuvable.");
  if (!canEdit(actor, row.ownerId)) throw new AccessError("Vous ne pouvez pas modifier ce produit.");
  return row;
}

export async function createProduct(actor: Actor, input: ProductInput, options: { catalog?: boolean; isDemo?: boolean } = {}) {
  const data = productInputSchema.parse(input);
  if (options.catalog && actor.role !== "admin") throw new AccessError("Seul un administrateur alimente le catalogue partagé.");
  const [row] = await db
    .insert(products)
    .values({
      ...data,
      slug: slugify(data.name),
      ownerId: options.catalog ? null : actor.id,
      isDemo: options.isDemo ?? false,
      createdBy: actor.id,
    })
    .returning();
  await audit(actor, "product.created", { type: "product", id: row.id }, { catalog: Boolean(options.catalog), isDemo: row.isDemo });
  return row;
}

export async function updateProduct(actor: Actor, productId: string, input: ProductInput) {
  const data = productInputSchema.parse(input);
  await getProductForEdit(actor, productId);
  const [row] = await db.update(products).set({ ...data, updatedAt: new Date() }).where(eq(products.id, productId)).returning();
  await audit(actor, "product.updated", { type: "product", id: productId });
  return row;
}

export async function deleteProduct(actor: Actor, productId: string) {
  const product = await getProductForEdit(actor, productId);
  await db.delete(products).where(eq(products.id, productId));
  await audit(actor, "product.deleted", { type: "product", id: productId }, { name: product.name });
}

/* --------------------------------------------------------------- sources -- */

export const sourceInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  kind: z.enum(SOURCE_KINDS).refine((k) => k !== "demo", "Le type démonstration est réservé aux données d’exemple."),
  url: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || /^https?:\/\//i.test(v), "Adresse invalide."),
  termsUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || /^https?:\/\//i.test(v), "Adresse invalide."),
  termsNotes: z.string().trim().max(1000).optional().transform((v) => v || null),
  reliability: z.coerce.number().int().min(1).max(5),
});
export type SourceInput = z.input<typeof sourceInputSchema>;

export async function listSources(userId: string, mode?: DataMode) {
  const conditions = [or(isNull(dataSources.ownerId), eq(dataSources.ownerId, userId))!];
  if (mode) conditions.push(eq(dataSources.isDemo, mode === "demo"));
  return db.select().from(dataSources).where(and(...conditions)).orderBy(asc(dataSources.name));
}

export async function getUsableSource(actor: Actor, sourceId: string, isDemo: boolean, executor: Executor = db) {
  const [source] = await executor.select().from(dataSources).where(eq(dataSources.id, sourceId));
  if (!source) throw new NotFoundError("Source introuvable.");
  if (source.ownerId !== null && source.ownerId !== actor.id) throw new AccessError("Source non accessible.");
  if (source.isDemo !== isDemo) throw new AccessError("Les données de démonstration et les données réelles ne se mélangent pas.");
  return source;
}

export async function createSource(actor: Actor, input: SourceInput, options: { catalog?: boolean; connector?: string } = {}) {
  const data = sourceInputSchema.parse(input);
  if (options.catalog && actor.role !== "admin") throw new AccessError();
  const [row] = await db
    .insert(dataSources)
    .values({ ...data, connector: options.connector ?? null, ownerId: options.catalog ? null : actor.id })
    .returning();
  await audit(actor, "source.created", { type: "source", id: row.id }, { kind: row.kind, catalog: Boolean(options.catalog) });
  return row;
}

export async function deleteSource(actor: Actor, sourceId: string) {
  const [source] = await db.select().from(dataSources).where(eq(dataSources.id, sourceId));
  if (!source) throw new NotFoundError("Source introuvable.");
  if (!canEdit(actor, source.ownerId)) throw new AccessError();
  const [{ used }] = await db
    .select({ used: sql<number>`(select count(*) from ${productMetrics} where ${productMetrics.sourceId} = ${sourceId}) + (select count(*) from ${competitorOffers} where ${competitorOffers.sourceId} = ${sourceId})` })
    .from(dataSources)
    .where(eq(dataSources.id, sourceId));
  if (Number(used) > 0) throw new AccessError("Cette source est utilisée par des relevés : supprimez-les d’abord.");
  await db.delete(dataSources).where(eq(dataSources.id, sourceId));
  await audit(actor, "source.deleted", { type: "source", id: sourceId });
}

/** Default "manual entry" source of a user, created on first use. */
export async function manualSourceFor(actor: Actor) {
  const [existing] = await db
    .select()
    .from(dataSources)
    .where(and(eq(dataSources.ownerId, actor.id), eq(dataSources.kind, "manual"), eq(dataSources.name, "Saisie manuelle")));
  if (existing) return existing;
  const [row] = await db
    .insert(dataSources)
    .values({
      ownerId: actor.id,
      name: "Saisie manuelle",
      kind: "manual",
      reliability: 3,
      termsNotes: "Relevés saisis par l’utilisateur, qui en garantit la provenance.",
    })
    .returning();
  return row;
}

/* --------------------------------------------------------------- metrics -- */

export const metricPointSchema = z.object({
  metric: z.enum(METRIC_KINDS),
  value: z.number().finite().nonnegative(),
  currency: z.string().length(3).nullable().optional(),
  observedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type MetricPoint = z.infer<typeof metricPointSchema>;

/** Upserts points (one value per product, source, metric and day). */
export async function upsertMetricPoints(actor: Actor, productId: string, sourceId: string, points: MetricPoint[], executor: Executor = db) {
  const product = await getProductForEdit(actor, productId, executor);
  const source = await getUsableSource(actor, sourceId, product.isDemo, executor);
  const parsed = points.map((p) => metricPointSchema.parse(p));
  if (parsed.length === 0) return { written: 0 };
  const now = new Date();
  for (let i = 0; i < parsed.length; i += 500) {
    const chunk = parsed.slice(i, i + 500);
    await executor
      .insert(productMetrics)
      .values(
        chunk.map((p) => ({
          productId,
          sourceId: source.id,
          metric: p.metric,
          value: p.value,
          currency: p.metric === "price" ? (p.currency ?? "EUR") : null,
          observedOn: p.observedOn,
          isDemo: product.isDemo,
          createdBy: actor.id,
          collectedAt: now,
        })),
      )
      .onConflictDoUpdate({
        target: [productMetrics.productId, productMetrics.sourceId, productMetrics.metric, productMetrics.observedOn],
        set: { value: sql`excluded.value`, currency: sql`excluded.currency`, collectedAt: now },
      });
  }
  const latest = parsed.map((p) => p.observedOn).sort().at(-1)!;
  await executor
    .update(dataSources)
    .set({ lastCollectedAt: now, lastRefreshedAt: now, lastStatus: "ok", lastError: null })
    .where(eq(dataSources.id, source.id));
  await executor.update(products).set({ updatedAt: now }).where(eq(products.id, productId));
  return { written: parsed.length, latest };
}

export async function deleteMetricPoint(actor: Actor, pointId: string) {
  const [point] = await db.select().from(productMetrics).where(eq(productMetrics.id, pointId));
  if (!point) throw new NotFoundError("Relevé introuvable.");
  await getProductForEdit(actor, point.productId);
  await db.delete(productMetrics).where(eq(productMetrics.id, pointId));
  await audit(actor, "metric.deleted", { type: "product", id: point.productId }, { metric: point.metric, observedOn: point.observedOn });
  return point.productId;
}

export async function getProductMetrics(productId: string, isDemo: boolean) {
  return db
    .select({
      id: productMetrics.id,
      metric: productMetrics.metric,
      value: productMetrics.value,
      currency: productMetrics.currency,
      observedOn: productMetrics.observedOn,
      collectedAt: productMetrics.collectedAt,
      sourceId: productMetrics.sourceId,
      sourceName: dataSources.name,
      sourceKind: dataSources.kind,
      sourceUrl: dataSources.url,
      sourceReliability: dataSources.reliability,
      sourceTermsUrl: dataSources.termsUrl,
    })
    .from(productMetrics)
    .innerJoin(dataSources, eq(dataSources.id, productMetrics.sourceId))
    .where(and(eq(productMetrics.productId, productId), eq(productMetrics.isDemo, isDemo)))
    .orderBy(asc(productMetrics.metric), asc(productMetrics.observedOn));
}

export async function latestPriceOf(productId: string, isDemo: boolean, executor: Executor = db) {
  const [row] = await executor
    .select({ value: productMetrics.value, currency: productMetrics.currency, observedOn: productMetrics.observedOn })
    .from(productMetrics)
    .where(and(eq(productMetrics.productId, productId), eq(productMetrics.metric, "price"), eq(productMetrics.isDemo, isDemo)))
    .orderBy(desc(productMetrics.observedOn), desc(productMetrics.collectedAt))
    .limit(1);
  return row ?? null;
}

/* ---------------------------------------------------- competitors, offers -- */

export const competitorInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  website: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || /^https?:\/\//i.test(v), "Adresse invalide."),
  notes: z.string().trim().max(2000).optional().transform((v) => v || null),
});

export async function listCompetitors(userId: string, mode: DataMode) {
  return db
    .select({
      id: competitors.id,
      name: competitors.name,
      website: competitors.website,
      notes: competitors.notes,
      ownerId: competitors.ownerId,
      isDemo: competitors.isDemo,
      offers: sql<number>`(select count(*)::int from ${competitorOffers} where ${competitorOffers.competitorId} = ${competitors.id})`,
      lastSeen: sql<string | null>`(select max(${competitorOffers.observedOn})::text from ${competitorOffers} where ${competitorOffers.competitorId} = ${competitors.id})`,
    })
    .from(competitors)
    .where(and(or(isNull(competitors.ownerId), eq(competitors.ownerId, userId)), eq(competitors.isDemo, mode === "demo")))
    .orderBy(asc(competitors.name));
}

export async function createCompetitor(actor: Actor, input: z.input<typeof competitorInputSchema>, options: { catalog?: boolean; isDemo?: boolean } = {}) {
  const data = competitorInputSchema.parse(input);
  if (options.catalog && actor.role !== "admin") throw new AccessError();
  const [row] = await db
    .insert(competitors)
    .values({ ...data, ownerId: options.catalog ? null : actor.id, isDemo: options.isDemo ?? false })
    .returning();
  await audit(actor, "competitor.created", { type: "competitor", id: row.id });
  return row;
}

export async function findOrCreateCompetitor(actor: Actor, name: string, ownerId: string | null, isDemo: boolean, executor: Executor = db) {
  const ownerCondition = ownerId === null ? isNull(competitors.ownerId) : eq(competitors.ownerId, ownerId);
  const [existing] = await executor
    .select()
    .from(competitors)
    .where(and(ownerCondition, sql`lower(${competitors.name}) = ${name.trim().toLowerCase()}`, eq(competitors.isDemo, isDemo)));
  if (existing) return existing;
  const [row] = await executor.insert(competitors).values({ name: name.trim(), ownerId, isDemo }).returning();
  return row;
}

export async function deleteCompetitor(actor: Actor, competitorId: string) {
  const [row] = await db.select().from(competitors).where(eq(competitors.id, competitorId));
  if (!row) throw new NotFoundError("Concurrent introuvable.");
  if (!canEdit(actor, row.ownerId)) throw new AccessError();
  const affected = await db.selectDistinct({ productId: competitorOffers.productId }).from(competitorOffers).where(eq(competitorOffers.competitorId, competitorId));
  await db.delete(competitors).where(eq(competitors.id, competitorId));
  await audit(actor, "competitor.deleted", { type: "competitor", id: competitorId }, { name: row.name });
  return affected.map((a) => a.productId);
}

export const offerInputSchema = z.object({
  productId: z.uuid(),
  competitorId: z.uuid(),
  sourceId: z.uuid(),
  title: z.string().trim().min(1).max(200),
  url: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || /^https?:\/\//i.test(v), "Adresse invalide."),
  priceCents: z.number().int().nonnegative().nullable(),
  currency: z.string().length(3).default("EUR"),
  rating: z.number().min(0).max(5).nullable(),
  reviewCount: z.number().int().nonnegative().nullable(),
  observedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function addOffer(actor: Actor, input: z.input<typeof offerInputSchema>, executor: Executor = db) {
  const data = offerInputSchema.parse(input);
  const product = await getProductForEdit(actor, data.productId, executor);
  const [competitor] = await executor.select().from(competitors).where(eq(competitors.id, data.competitorId));
  if (!competitor || (competitor.ownerId !== null && competitor.ownerId !== actor.id)) throw new NotFoundError("Concurrent introuvable.");
  if (competitor.isDemo !== product.isDemo) throw new AccessError("Les données de démonstration et les données réelles ne se mélangent pas.");
  await getUsableSource(actor, data.sourceId, product.isDemo, executor);
  const [row] = await executor.insert(competitorOffers).values({ ...data, currency: data.currency.toUpperCase(), isDemo: product.isDemo }).returning();
  await executor.update(products).set({ updatedAt: new Date() }).where(eq(products.id, product.id));
  return row;
}

export async function deleteOffer(actor: Actor, offerId: string) {
  const [offer] = await db.select().from(competitorOffers).where(eq(competitorOffers.id, offerId));
  if (!offer) throw new NotFoundError("Offre introuvable.");
  await getProductForEdit(actor, offer.productId);
  await db.delete(competitorOffers).where(eq(competitorOffers.id, offerId));
  await audit(actor, "offer.deleted", { type: "product", id: offer.productId });
  return offer.productId;
}

export async function getProductOffers(productId: string, isDemo: boolean) {
  return db
    .select({
      id: competitorOffers.id,
      competitorId: competitorOffers.competitorId,
      competitorName: competitors.name,
      title: competitorOffers.title,
      url: competitorOffers.url,
      priceCents: competitorOffers.priceCents,
      currency: competitorOffers.currency,
      rating: competitorOffers.rating,
      reviewCount: competitorOffers.reviewCount,
      observedOn: competitorOffers.observedOn,
      sourceId: competitorOffers.sourceId,
      sourceName: dataSources.name,
    })
    .from(competitorOffers)
    .innerJoin(competitors, eq(competitors.id, competitorOffers.competitorId))
    .innerJoin(dataSources, eq(dataSources.id, competitorOffers.sourceId))
    .where(and(eq(competitorOffers.productId, productId), eq(competitorOffers.isDemo, isDemo)))
    .orderBy(desc(competitorOffers.observedOn), asc(competitors.name));
}

export async function getCompetitorOffers(userId: string, competitorId: string) {
  const [competitor] = await db
    .select()
    .from(competitors)
    .where(and(eq(competitors.id, competitorId), or(isNull(competitors.ownerId), eq(competitors.ownerId, userId))));
  if (!competitor) return null;
  const offers = await db
    .select({
      id: competitorOffers.id,
      productId: competitorOffers.productId,
      productName: products.name,
      productSlug: products.slug,
      title: competitorOffers.title,
      url: competitorOffers.url,
      priceCents: competitorOffers.priceCents,
      currency: competitorOffers.currency,
      rating: competitorOffers.rating,
      reviewCount: competitorOffers.reviewCount,
      observedOn: competitorOffers.observedOn,
      sourceName: dataSources.name,
    })
    .from(competitorOffers)
    .innerJoin(products, eq(products.id, competitorOffers.productId))
    .innerJoin(dataSources, eq(dataSources.id, competitorOffers.sourceId))
    .where(and(eq(competitorOffers.competitorId, competitorId), visibleTo(userId)))
    .orderBy(asc(products.name), asc(competitorOffers.observedOn));
  return { competitor, offers };
}

export const METRIC_UNITS: Record<MetricKind, string> = {
  search_interest: "sur 100",
  demand_index: "sur 100",
  wiki_pageviews: "vues par jour",
  news_volume: "articles",
  price: "prix",
  review_count: "avis",
  rating: "sur 5",
  seller_count: "vendeurs",
  listing_count: "annonces",
};
