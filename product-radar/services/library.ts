/**
 * Personal library: favourites, watchlist (notes, comments, order, history),
 * product view history and saved comparisons.
 */
import { and, asc, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/database/client";
import { comparisons, favorites, productViews, products, scoreSnapshots, watchlistEvents, watchlistItems } from "@/database/schema";
import { MAX_COMPARED } from "@/features/compare/conclusion";

async function assertVisible(userId: string, productId: string) {
  const [row] = await db
    .select({ id: products.id, name: products.name })
    .from(products)
    .where(and(eq(products.id, productId), or(isNull(products.ownerId), eq(products.ownerId, userId))));
  if (!row) throw new Error("Produit introuvable.");
  return row;
}

const latestScore = sql<number | null>`(select ${scoreSnapshots.total} from ${scoreSnapshots} where ${scoreSnapshots.productId} = ${products.id} order by ${scoreSnapshots.computedAt} desc limit 1)`;
const latestTrend = sql<string | null>`(select ${scoreSnapshots.trendStatus} from ${scoreSnapshots} where ${scoreSnapshots.productId} = ${products.id} order by ${scoreSnapshots.computedAt} desc limit 1)`;

/* ------------------------------------------------------------ favourites -- */

export async function toggleFavorite(userId: string, productId: string): Promise<boolean> {
  await assertVisible(userId, productId);
  const deleted = await db.delete(favorites).where(and(eq(favorites.userId, userId), eq(favorites.productId, productId))).returning();
  if (deleted.length > 0) return false;
  await db.insert(favorites).values({ userId, productId }).onConflictDoNothing();
  return true;
}

export async function listFavorites(userId: string) {
  return db
    .select({
      productId: products.id,
      slug: products.slug,
      name: products.name,
      category: products.category,
      isDemo: products.isDemo,
      addedAt: favorites.createdAt,
      total: latestScore,
      trendStatus: latestTrend,
    })
    .from(favorites)
    .innerJoin(products, eq(products.id, favorites.productId))
    .where(and(eq(favorites.userId, userId), or(isNull(products.ownerId), eq(products.ownerId, userId))))
    .orderBy(desc(favorites.createdAt));
}

export async function favoriteIds(userId: string): Promise<Set<string>> {
  const rows = await db.select({ id: favorites.productId }).from(favorites).where(eq(favorites.userId, userId));
  return new Set(rows.map((r) => r.id));
}

/* ------------------------------------------------------------- watchlist -- */

async function logEvent(userId: string, productId: string, kind: (typeof watchlistEvents.$inferInsert)["kind"], body?: string | null) {
  await db.insert(watchlistEvents).values({ userId, productId, kind, body: body ?? null });
}

export async function addToWatchlist(userId: string, productId: string, note?: string) {
  await assertVisible(userId, productId);
  const [max] = await db.select({ p: sql<number>`coalesce(max(${watchlistItems.position}), -1)::int` }).from(watchlistItems).where(eq(watchlistItems.userId, userId));
  const inserted = await db
    .insert(watchlistItems)
    .values({ userId, productId, note: note?.trim() || null, position: (max?.p ?? -1) + 1 })
    .onConflictDoNothing()
    .returning();
  if (inserted.length > 0) await logEvent(userId, productId, "added", note?.trim() || null);
  return inserted.length > 0;
}

export async function removeFromWatchlist(userId: string, productId: string) {
  const deleted = await db.delete(watchlistItems).where(and(eq(watchlistItems.userId, userId), eq(watchlistItems.productId, productId))).returning();
  if (deleted.length > 0) await logEvent(userId, productId, "removed");
}

export async function updateWatchNote(userId: string, productId: string, note: string) {
  const clean = note.trim().slice(0, 2000);
  const updated = await db
    .update(watchlistItems)
    .set({ note: clean || null, updatedAt: new Date() })
    .where(and(eq(watchlistItems.userId, userId), eq(watchlistItems.productId, productId)))
    .returning();
  if (updated.length === 0) throw new Error("Ce produit n’est pas dans votre liste de suivi.");
  await logEvent(userId, productId, "note", clean || "(note effacée)");
}

export async function addWatchComment(userId: string, productId: string, comment: string) {
  const clean = comment.trim();
  if (clean.length < 1 || clean.length > 2000) throw new Error("Le commentaire doit contenir entre 1 et 2 000 caractères.");
  const [item] = await db.select({ id: watchlistItems.id }).from(watchlistItems).where(and(eq(watchlistItems.userId, userId), eq(watchlistItems.productId, productId)));
  if (!item) throw new Error("Ce produit n’est pas dans votre liste de suivi.");
  await logEvent(userId, productId, "comment", clean);
}

/** Moves an item one step up or down by swapping positions. */
export async function moveWatchItem(userId: string, productId: string, direction: "up" | "down") {
  await db.transaction(async (tx) => {
    const items = await tx
      .select({ id: watchlistItems.id, productId: watchlistItems.productId, position: watchlistItems.position })
      .from(watchlistItems)
      .where(eq(watchlistItems.userId, userId))
      .orderBy(asc(watchlistItems.position), asc(watchlistItems.createdAt))
      .for("update");
    const index = items.findIndex((i) => i.productId === productId);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= items.length) return;
    const reordered = [...items];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    for (let i = 0; i < reordered.length; i += 1) {
      if (reordered[i].position !== i) await tx.update(watchlistItems).set({ position: i }).where(eq(watchlistItems.id, reordered[i].id));
    }
    await tx.insert(watchlistEvents).values({ userId, productId, kind: "moved", body: direction === "up" ? "Monté d’un rang" : "Descendu d’un rang" });
  });
}

export async function listWatchlist(userId: string) {
  return db
    .select({
      productId: products.id,
      slug: products.slug,
      name: products.name,
      category: products.category,
      isDemo: products.isDemo,
      note: watchlistItems.note,
      position: watchlistItems.position,
      addedAt: watchlistItems.createdAt,
      total: latestScore,
      trendStatus: latestTrend,
    })
    .from(watchlistItems)
    .innerJoin(products, eq(products.id, watchlistItems.productId))
    .where(and(eq(watchlistItems.userId, userId), or(isNull(products.ownerId), eq(products.ownerId, userId))))
    .orderBy(asc(watchlistItems.position), asc(watchlistItems.createdAt));
}

export async function watchedIds(userId: string): Promise<Set<string>> {
  const rows = await db.select({ id: watchlistItems.productId }).from(watchlistItems).where(eq(watchlistItems.userId, userId));
  return new Set(rows.map((r) => r.id));
}

export async function watchHistory(userId: string, productId?: string, limit = 100) {
  const conditions = [eq(watchlistEvents.userId, userId)];
  if (productId) conditions.push(eq(watchlistEvents.productId, productId));
  return db
    .select({
      id: watchlistEvents.id,
      kind: watchlistEvents.kind,
      body: watchlistEvents.body,
      createdAt: watchlistEvents.createdAt,
      productName: products.name,
      productSlug: products.slug,
    })
    .from(watchlistEvents)
    .innerJoin(products, eq(products.id, watchlistEvents.productId))
    .where(and(...conditions))
    .orderBy(desc(watchlistEvents.createdAt))
    .limit(limit);
}

/* ---------------------------------------------------------- view history -- */

/** Records a product view, at most once per product every 10 minutes. */
export async function recordView(userId: string, productId: string) {
  const [recent] = await db
    .select({ id: productViews.id })
    .from(productViews)
    .where(and(eq(productViews.userId, userId), eq(productViews.productId, productId), gt(productViews.viewedAt, new Date(Date.now() - 10 * 60_000))))
    .limit(1);
  if (!recent) await db.insert(productViews).values({ userId, productId });
}

export async function viewHistory(userId: string, limit = 100) {
  return db
    .select({
      id: productViews.id,
      viewedAt: productViews.viewedAt,
      slug: products.slug,
      name: products.name,
      category: products.category,
      isDemo: products.isDemo,
    })
    .from(productViews)
    .innerJoin(products, eq(products.id, productViews.productId))
    .where(and(eq(productViews.userId, userId), or(isNull(products.ownerId), eq(products.ownerId, userId))))
    .orderBy(desc(productViews.viewedAt))
    .limit(limit);
}

export async function clearViewHistory(userId: string) {
  await db.delete(productViews).where(eq(productViews.userId, userId));
}

/* ----------------------------------------------------------- comparisons -- */

export const comparisonInputSchema = z.object({
  name: z.string().trim().min(1, "Donnez un nom au comparatif.").max(120),
  productIds: z.array(z.uuid()).min(2, "Au moins deux produits.").max(MAX_COMPARED, `${MAX_COMPARED} produits au maximum.`),
});

export async function saveComparison(userId: string, input: z.input<typeof comparisonInputSchema>) {
  const data = comparisonInputSchema.parse(input);
  const ids = [...new Set(data.productIds)];
  const visible = await db
    .select({ id: products.id, isDemo: products.isDemo })
    .from(products)
    .where(and(inArray(products.id, ids), or(isNull(products.ownerId), eq(products.ownerId, userId))));
  if (visible.length !== ids.length) throw new Error("Un des produits est introuvable.");
  if (new Set(visible.map((v) => v.isDemo)).size > 1) throw new Error("Les données de démonstration ne se comparent pas aux données réelles.");
  const [row] = await db.insert(comparisons).values({ userId, name: data.name, productIds: ids }).returning();
  return row;
}

export async function listComparisons(userId: string) {
  return db.select().from(comparisons).where(eq(comparisons.userId, userId)).orderBy(desc(comparisons.createdAt));
}

export async function deleteComparison(userId: string, id: string) {
  await db.delete(comparisons).where(and(eq(comparisons.userId, userId), eq(comparisons.id, id)));
}
