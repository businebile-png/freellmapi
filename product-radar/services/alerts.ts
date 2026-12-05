/**
 * In-app alerts only. No e-mail, SMS or push notification is sent: external
 * notifications would need explicit consent and a delivery provider.
 */
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/database/client";
import {
  alertRules,
  alerts,
  notificationPreferences,
  products,
  watchlistItems,
  type AlertKind,
  type scoreSnapshots,
} from "@/database/schema";
import { TREND_LABELS, type TrendStatus } from "@/features/trends/trend";
import { formatCents } from "@/lib/format";

type Snapshot = typeof scoreSnapshots.$inferSelect;
type Product = typeof products.$inferSelect;
type Preferences = { score: boolean; trend: boolean; price: boolean; newData: boolean; billing: boolean };

const DEFAULT_PREFERENCES: Preferences = { score: true, trend: true, price: true, newData: false, billing: true };

async function preferencesFor(userIds: string[]): Promise<Map<string, Preferences>> {
  const map = new Map<string, Preferences>();
  for (const id of userIds) map.set(id, { ...DEFAULT_PREFERENCES });
  if (userIds.length === 0) return map;
  const rows = await db.select().from(notificationPreferences).where(inArray(notificationPreferences.userId, userIds));
  for (const r of rows) map.set(r.userId, { score: r.score, trend: r.trend, price: r.price, newData: r.newData, billing: r.billing });
  return map;
}

async function insertAlert(values: { userId: string; productId: string | null; ruleId?: string | null; kind: AlertKind; title: string; body: string; dedupeKey: string }) {
  await db.insert(alerts).values({ ...values, ruleId: values.ruleId ?? null }).onConflictDoNothing();
}

/** A user may only be alerted about a product they can see. */
const canSee = (product: Product, userId: string) => product.ownerId === null || product.ownerId === userId;

export async function evaluateScoreAlerts(product: Product, previous: Snapshot | null, next: Snapshot): Promise<void> {
  const watchers = (await db.select({ userId: watchlistItems.userId }).from(watchlistItems).where(eq(watchlistItems.productId, product.id)))
    .map((w) => w.userId)
    .filter((id) => canSee(product, id));
  const rules = await db
    .select()
    .from(alertRules)
    .where(
      and(
        eq(alertRules.enabled, true),
        or(eq(alertRules.productId, product.id), watchers.length ? and(isNull(alertRules.productId), inArray(alertRules.userId, watchers)) : sql`false`),
      ),
    );
  const prefs = await preferencesFor([...new Set([...watchers, ...rules.map((r) => r.userId)])]);
  const trendChanged = previous !== null && previous.trendStatus !== next.trendStatus;

  for (const userId of watchers) {
    const p = prefs.get(userId)!;
    if (trendChanged && p.trend) {
      await insertAlert({
        userId,
        productId: product.id,
        kind: "trend_change",
        title: `${product.name} : tendance ${TREND_LABELS[next.trendStatus as TrendStatus].toLowerCase()}`,
        body: `La tendance passe de « ${TREND_LABELS[previous!.trendStatus as TrendStatus]} » à « ${TREND_LABELS[next.trendStatus as TrendStatus]} ». Score actuel : ${next.total} sur 100.`,
        dedupeKey: `trend:${next.id}`,
      });
    }
    if (previous && previous.inputsHash !== next.inputsHash && p.newData) {
      await insertAlert({
        userId,
        productId: product.id,
        kind: "new_data",
        title: `${product.name} : nouvelles données`,
        body: `Les données du produit ont changé. Score : ${previous.total} puis ${next.total} sur 100.`,
        dedupeKey: `data:${next.id}`,
      });
    }
  }

  for (const rule of rules) {
    if (!canSee(product, rule.userId)) continue;
    const p = prefs.get(rule.userId)!;
    const threshold = rule.threshold ?? 0;
    const before = previous?.total ?? null;
    if (rule.kind === "score_above" && p.score && next.total >= threshold && (before === null || before < threshold)) {
      await insertAlert({
        userId: rule.userId,
        productId: product.id,
        ruleId: rule.id,
        kind: "score_above",
        title: `${product.name} atteint ${next.total} sur 100`,
        body: `Le score dépasse votre seuil de ${threshold} sur 100.`,
        dedupeKey: `rule:${rule.id}:${next.id}`,
      });
    }
    if (rule.kind === "score_below" && p.score && next.total < threshold && (before === null || before >= threshold)) {
      await insertAlert({
        userId: rule.userId,
        productId: product.id,
        ruleId: rule.id,
        kind: "score_below",
        title: `${product.name} passe sous ${threshold} sur 100`,
        body: `Le score est maintenant de ${next.total} sur 100.`,
        dedupeKey: `rule:${rule.id}:${next.id}`,
      });
    }
    if (rule.kind === "trend_change" && rule.productId && trendChanged && p.trend && !watchers.includes(rule.userId)) {
      await insertAlert({
        userId: rule.userId,
        productId: product.id,
        ruleId: rule.id,
        kind: "trend_change",
        title: `${product.name} : changement de tendance`,
        body: `Nouvelle tendance : ${TREND_LABELS[next.trendStatus as TrendStatus]}.`,
        dedupeKey: `trend:${next.id}`,
      });
    }
  }
}

export async function evaluatePriceAlerts(
  product: Product,
  before: { value: number; currency: string | null } | null,
  after: { value: number; currency: string | null; observedOn: string } | null,
): Promise<void> {
  if (!before || !after || before.value === after.value || before.value <= 0) return;
  const change = (after.value - before.value) / before.value;
  const watchers = (await db.select({ userId: watchlistItems.userId }).from(watchlistItems).where(eq(watchlistItems.productId, product.id)))
    .map((w) => w.userId)
    .filter((id) => canSee(product, id));
  const rules = await db
    .select()
    .from(alertRules)
    .where(and(eq(alertRules.enabled, true), eq(alertRules.kind, "price_change"), eq(alertRules.productId, product.id)));
  const prefs = await preferencesFor([...new Set([...watchers, ...rules.map((r) => r.userId)])]);
  const pct = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1, signDisplay: "always" }).format(change * 100);
  const body = `Prix relevé : ${formatCents(before.value, before.currency ?? "EUR")} puis ${formatCents(after.value, after.currency ?? "EUR")} (${pct} %).`;
  const recipients = new Map<string, string | null>();
  for (const userId of watchers) if (prefs.get(userId)!.price) recipients.set(userId, null);
  for (const rule of rules) {
    if (!canSee(product, rule.userId) || !prefs.get(rule.userId)!.price) continue;
    if (Math.abs(change * 100) >= (rule.threshold ?? 0)) recipients.set(rule.userId, rule.id);
  }
  for (const [userId, ruleId] of recipients) {
    await insertAlert({
      userId,
      productId: product.id,
      ruleId,
      kind: "price_change",
      title: `${product.name} : changement de prix`,
      body,
      dedupeKey: `price:${product.id}:${after.observedOn}:${after.value}`,
    });
  }
}

/* ------------------------------------------------------------ user side -- */

export async function listAlerts(userId: string, options: { unreadOnly?: boolean; limit?: number } = {}) {
  const conditions = [eq(alerts.userId, userId)];
  if (options.unreadOnly) conditions.push(isNull(alerts.readAt));
  return db
    .select({
      id: alerts.id,
      kind: alerts.kind,
      title: alerts.title,
      body: alerts.body,
      readAt: alerts.readAt,
      createdAt: alerts.createdAt,
      productSlug: products.slug,
    })
    .from(alerts)
    .leftJoin(products, eq(products.id, alerts.productId))
    .where(and(...conditions))
    .orderBy(desc(alerts.createdAt))
    .limit(options.limit ?? 100);
}

export async function unreadAlertCount(userId: string): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(alerts).where(and(eq(alerts.userId, userId), isNull(alerts.readAt)));
  return row?.n ?? 0;
}

export async function markAlertsRead(userId: string, alertId?: string) {
  const conditions = [eq(alerts.userId, userId), isNull(alerts.readAt)];
  if (alertId) conditions.push(eq(alerts.id, alertId));
  await db.update(alerts).set({ readAt: new Date() }).where(and(...conditions));
}

export async function deleteAlert(userId: string, alertId: string) {
  await db.delete(alerts).where(and(eq(alerts.userId, userId), eq(alerts.id, alertId)));
}

export const ruleInputSchema = z
  .object({
    kind: z.enum(["score_above", "score_below", "trend_change", "price_change"]),
    productId: z.uuid().nullable(),
    threshold: z.number().min(0).max(100).nullable(),
  })
  .refine((r) => (r.kind === "score_above" || r.kind === "score_below" ? r.threshold !== null : true), "Indiquez un seuil de score.")
  .refine((r) => (r.kind === "trend_change" || r.kind === "price_change" ? r.productId !== null : true), "Choisissez un produit.");

export async function listRules(userId: string) {
  return db
    .select({
      id: alertRules.id,
      kind: alertRules.kind,
      threshold: alertRules.threshold,
      enabled: alertRules.enabled,
      createdAt: alertRules.createdAt,
      productName: products.name,
      productSlug: products.slug,
    })
    .from(alertRules)
    .leftJoin(products, eq(products.id, alertRules.productId))
    .where(eq(alertRules.userId, userId))
    .orderBy(desc(alertRules.createdAt));
}

export async function createRule(userId: string, input: z.input<typeof ruleInputSchema>) {
  const data = ruleInputSchema.parse(input);
  if (data.productId) {
    const [product] = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, data.productId), or(isNull(products.ownerId), eq(products.ownerId, userId))));
    if (!product) throw new Error("Produit introuvable.");
  }
  const [count] = await db.select({ n: sql<number>`count(*)::int` }).from(alertRules).where(eq(alertRules.userId, userId));
  if ((count?.n ?? 0) >= 100) throw new Error("Limite de 100 règles atteinte.");
  const [row] = await db.insert(alertRules).values({ userId, ...data }).returning();
  return row;
}

export async function setRuleEnabled(userId: string, ruleId: string, enabled: boolean) {
  await db.update(alertRules).set({ enabled }).where(and(eq(alertRules.userId, userId), eq(alertRules.id, ruleId)));
}

export async function deleteRule(userId: string, ruleId: string) {
  await db.delete(alertRules).where(and(eq(alertRules.userId, userId), eq(alertRules.id, ruleId)));
}

export async function getPreferences(userId: string): Promise<Preferences> {
  return (await preferencesFor([userId])).get(userId)!;
}

export async function updatePreferences(userId: string, prefs: Preferences) {
  await db
    .insert(notificationPreferences)
    .values({ userId, ...prefs, updatedAt: new Date() })
    .onConflictDoUpdate({ target: notificationPreferences.userId, set: { ...prefs, updatedAt: new Date() } });
}
