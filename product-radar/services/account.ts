/**
 * Account self-service: active sessions and the personal data export
 * (right of access and portability). Only the requesting user's rows.
 */
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { db } from "@/database/client";
import {
  accessGrants,
  aiAnalyses,
  alertRules,
  alerts,
  comparisons,
  competitorOffers,
  competitors,
  dataSources,
  favorites,
  importJobs,
  notificationPreferences,
  payments,
  productMetrics,
  products,
  productViews,
  session,
  subscriptionEvents,
  subscriptions,
  user,
  watchlistEvents,
  watchlistItems,
} from "@/database/schema";

export async function listActiveSessions(userId: string) {
  return db
    .select({ id: session.id, createdAt: session.createdAt, updatedAt: session.updatedAt, expiresAt: session.expiresAt, userAgent: session.userAgent })
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, new Date())))
    .orderBy(desc(session.updatedAt));
}

/** Readable device label from a user agent, without storing anything new. */
export function deviceLabel(userAgent: string | null): string {
  if (!userAgent) return "Appareil inconnu";
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Firefox\//.test(userAgent)
      ? "Firefox"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Safari\//.test(userAgent)
          ? "Safari"
          : "Navigateur";
  const system = /Android/.test(userAgent)
    ? "Android"
    : /iPhone|iPad/.test(userAgent)
      ? "iOS"
      : /Mac OS X/.test(userAgent)
        ? "macOS"
        : /Windows/.test(userAgent)
          ? "Windows"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "système inconnu";
  return `${browser} sur ${system}`;
}

export async function exportPersonalData(userId: string) {
  const [profile] = await db
    .select({ id: user.id, name: user.name, email: user.email, emailVerified: user.emailVerified, role: user.role, createdAt: user.createdAt })
    .from(user)
    .where(eq(user.id, userId));
  const ownProducts = await db.select().from(products).where(eq(products.ownerId, userId));
  const productIds = ownProducts.map((p) => p.id);
  const [metrics, offers] = productIds.length
    ? await Promise.all([
        db.select().from(productMetrics).where(inArray(productMetrics.productId, productIds)),
        db.select().from(competitorOffers).where(inArray(competitorOffers.productId, productIds)),
      ])
    : [[], []];
  const [
    ownSources,
    ownCompetitors,
    favs,
    watch,
    watchEv,
    views,
    comps,
    rules,
    alertRows,
    prefs,
    analyses,
    imports,
    sub,
    pays,
    grants,
    subEvents,
  ] = await Promise.all([
    db.select().from(dataSources).where(eq(dataSources.ownerId, userId)),
    db.select().from(competitors).where(eq(competitors.ownerId, userId)),
    db.select().from(favorites).where(eq(favorites.userId, userId)),
    db.select().from(watchlistItems).where(eq(watchlistItems.userId, userId)),
    db.select().from(watchlistEvents).where(eq(watchlistEvents.userId, userId)),
    db.select().from(productViews).where(eq(productViews.userId, userId)),
    db.select().from(comparisons).where(eq(comparisons.userId, userId)),
    db.select().from(alertRules).where(eq(alertRules.userId, userId)),
    db.select().from(alerts).where(eq(alerts.userId, userId)),
    db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, userId)),
    db.select().from(aiAnalyses).where(eq(aiAnalyses.userId, userId)),
    db.select().from(importJobs).where(eq(importJobs.userId, userId)),
    db.select().from(subscriptions).where(eq(subscriptions.userId, userId)),
    db
      .select({
        provider: payments.provider,
        providerOrderId: payments.providerOrderId,
        buyerEmail: payments.buyerEmail,
        amountCents: payments.amountCents,
        currency: payments.currency,
        status: payments.status,
        reviewStatus: payments.reviewStatus,
        purchasedAt: payments.purchasedAt,
        offerSnapshot: payments.offerSnapshot,
      })
      .from(payments)
      .where(eq(payments.userId, userId)),
    db.select({ startsAt: accessGrants.startsAt, endsAt: accessGrants.endsAt, revokedAt: accessGrants.revokedAt }).from(accessGrants).where(eq(accessGrants.userId, userId)),
    db
      .select({ kind: subscriptionEvents.kind, fromStatus: subscriptionEvents.fromStatus, toStatus: subscriptionEvents.toStatus, createdAt: subscriptionEvents.createdAt })
      .from(subscriptionEvents)
      .where(eq(subscriptionEvents.userId, userId)),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    notice: "Export des données personnelles et des contenus de votre compte PRODUCT RADAR (droit d’accès et de portabilité).",
    profile,
    products: ownProducts,
    productMetrics: metrics,
    competitorOffers: offers,
    sources: ownSources,
    competitors: ownCompetitors,
    favorites: favs,
    watchlist: watch,
    watchlistEvents: watchEv,
    productViews: views,
    comparisons: comps,
    alertRules: rules,
    alerts: alertRows,
    notificationPreferences: prefs,
    aiAnalyses: analyses,
    importJobs: imports,
    subscription: sub[0] ?? null,
    payments: pays,
    accessGrants: grants,
    subscriptionEvents: subEvents,
  };
}
