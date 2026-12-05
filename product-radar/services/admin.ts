/**
 * Administration: users and roles, payments to review, audit log, overview.
 * Every function here is called from pages already restricted by role; the
 * role checks below are a second barrier.
 */
import { and, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@/database/client";
import {
  accessGrants,
  auditLogs,
  contactMessages,
  payments,
  products,
  subscriptionEvents,
  subscriptions,
  user,
  USER_ROLES,
  type PaymentReviewStatus,
  type UserRole,
} from "@/database/schema";
import { audit } from "@/services/audit";
import { getEntitlement, normalizeEmail, recordPayment, type RecordOutcome } from "@/services/billing/billing-service";
import { AccessError, type Actor } from "@/services/catalog";

function assertRole(actor: Actor, roles: UserRole[]) {
  if (!roles.includes(actor.role)) throw new AccessError();
}

export async function adminOverview() {
  const [users] = await db.select({ total: count(), verified: sql<number>`count(*) filter (where ${user.emailVerified})::int` }).from(user);
  const statuses = await db.select({ status: subscriptions.status, n: count() }).from(subscriptions).groupBy(subscriptions.status);
  const [toReview] = await db
    .select({ n: count() })
    .from(payments)
    .where(and(eq(payments.status, "paid"), inArray(payments.reviewStatus, ["needs_review", "awaiting_account"])));
  const [paid] = await db
    .select({ n: count(), gross: sql<number>`coalesce(sum(${payments.amountCents}), 0)::int` })
    .from(payments)
    .where(eq(payments.status, "paid"));
  const [messages] = await db.select({ n: count() }).from(contactMessages).where(eq(contactMessages.status, "new"));
  const [catalog] = await db
    .select({ real: sql<number>`count(*) filter (where not ${products.isDemo})::int`, demo: sql<number>`count(*) filter (where ${products.isDemo})::int` })
    .from(products);
  return {
    users: users.total,
    verifiedUsers: users.verified,
    subscriptions: Object.fromEntries(statuses.map((s) => [s.status, s.n])) as Record<string, number>,
    paymentsToReview: toReview.n,
    paidPayments: paid.n,
    paidGrossCents: paid.gross,
    newMessages: messages.n,
    realProducts: catalog.real,
    demoProducts: catalog.demo,
  };
}

export async function listUsers(filters: { q?: string; page?: number }) {
  const pageSize = 50;
  const page = Math.max(1, filters.page ?? 1);
  const where = filters.q ? or(ilike(user.email, `%${filters.q}%`), ilike(user.name, `%${filters.q}%`)) : undefined;
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      role: user.role,
      createdAt: user.createdAt,
      status: subscriptions.status,
      periodEnd: subscriptions.currentPeriodEnd,
      suspendedAt: subscriptions.suspendedAt,
    })
    .from(user)
    .leftJoin(subscriptions, eq(subscriptions.userId, user.id))
    .where(where)
    .orderBy(desc(user.createdAt))
    .limit(pageSize + 1)
    .offset((page - 1) * pageSize);
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize, page };
}

export async function getUserDetail(userId: string) {
  const [account] = await db.select().from(user).where(eq(user.id, userId));
  if (!account) return null;
  const [entitlement, userPayments, grants, events, logs, subscription] = await Promise.all([
    getEntitlement(userId),
    db.select().from(payments).where(eq(payments.userId, userId)).orderBy(desc(payments.purchasedAt)),
    db.select().from(accessGrants).where(eq(accessGrants.userId, userId)).orderBy(desc(accessGrants.startsAt)),
    db.select().from(subscriptionEvents).where(eq(subscriptionEvents.userId, userId)).orderBy(desc(subscriptionEvents.createdAt)).limit(50),
    db
      .select()
      .from(auditLogs)
      .where(or(and(eq(auditLogs.targetType, "user"), eq(auditLogs.targetId, userId)), eq(auditLogs.actorId, userId)))
      .orderBy(desc(auditLogs.createdAt))
      .limit(50),
    db.select().from(subscriptions).where(eq(subscriptions.userId, userId)),
  ]);
  return { account, entitlement, payments: userPayments, grants, events, logs, subscription: subscription[0] ?? null };
}

export async function setUserRole(actor: Actor, userId: string, role: UserRole) {
  assertRole(actor, ["admin"]);
  if (!(USER_ROLES as readonly string[]).includes(role)) throw new AccessError("Rôle inconnu.");
  const [target] = await db.select({ id: user.id, role: user.role }).from(user).where(eq(user.id, userId));
  if (!target) throw new AccessError("Utilisateur introuvable.");
  if (target.role === "admin" && role !== "admin") {
    const [admins] = await db.select({ n: count() }).from(user).where(eq(user.role, "admin"));
    if (admins.n <= 1) throw new AccessError("Impossible de retirer le dernier administrateur.");
  }
  await db.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, userId));
  await audit(actor, "user.role_changed", { type: "user", id: userId }, { from: target.role, to: role });
}

export async function listPayments(filters: { review?: PaymentReviewStatus | "to_review"; q?: string }) {
  const conditions: SQL[] = [];
  if (filters.review === "to_review") conditions.push(and(eq(payments.status, "paid"), inArray(payments.reviewStatus, ["needs_review", "awaiting_account"]))!);
  else if (filters.review) conditions.push(eq(payments.reviewStatus, filters.review));
  if (filters.q) conditions.push(or(ilike(payments.buyerEmail, `%${filters.q}%`), ilike(payments.providerOrderId, `%${filters.q}%`))!);
  return db
    .select({
      id: payments.id,
      provider: payments.provider,
      providerOrderId: payments.providerOrderId,
      buyerEmail: payments.buyerEmail,
      userId: payments.userId,
      amountCents: payments.amountCents,
      currency: payments.currency,
      status: payments.status,
      reviewStatus: payments.reviewStatus,
      reviewReason: payments.reviewReason,
      purchasedAt: payments.purchasedAt,
      verificationMethod: payments.verificationMethod,
      grantEndsAt: accessGrants.endsAt,
      grantRevokedAt: accessGrants.revokedAt,
      userEmailVerified: user.emailVerified,
    })
    .from(payments)
    .leftJoin(accessGrants, eq(accessGrants.paymentId, payments.id))
    .leftJoin(user, eq(user.id, payments.userId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(payments.purchasedAt))
    .limit(200);
}

const targetUser = alias(user, "target_user");

export async function listAuditLogs(filters: { action?: string; page?: number }) {
  const pageSize = 100;
  const page = Math.max(1, filters.page ?? 1);
  const rows = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      actorRole: auditLogs.actorRole,
      actorEmail: user.email,
      targetType: auditLogs.targetType,
      targetId: auditLogs.targetId,
      // A deleted account keeps its log entries, but no longer has a page to link to.
      targetUserExists: sql<boolean>`${targetUser.id} is not null`,
      metadata: auditLogs.metadata,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .leftJoin(user, eq(user.id, auditLogs.actorId))
    .leftJoin(targetUser, and(eq(auditLogs.targetType, "user"), eq(targetUser.id, auditLogs.targetId)))
    .where(filters.action ? ilike(auditLogs.action, `${filters.action}%`) : undefined)
    .orderBy(desc(auditLogs.createdAt))
    .limit(pageSize + 1)
    .offset((page - 1) * pageSize);
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize, page };
}

/* ------------------------------------------------- Beacons order import -- */

/**
 * Orders as exported from Beacons (Beacons connector data or a manual copy
 * of the order list). Amounts are in cents. The server checks the amount and
 * currency against the offer before opening any access.
 */
export const beaconsOrderSchema = z.object({
  orderId: z.string().trim().min(1).max(200),
  buyerEmail: z.email().max(320),
  amountCents: z.number().int().positive(),
  currency: z.string().trim().length(3),
  status: z.enum(["paid", "pending", "failed", "refunded"]),
  purchasedAt: z.coerce.date(),
});
export const beaconsImportSchema = z.object({ orders: z.array(beaconsOrderSchema).min(1).max(500) });

export type ImportedOrderOutcome = { orderId: string; result: RecordOutcome | null; error?: string };

export async function importBeaconsOrders(payload: unknown, actor: Actor | null): Promise<ImportedOrderOutcome[]> {
  const { orders } = beaconsImportSchema.parse(payload);
  const outcomes: ImportedOrderOutcome[] = [];
  for (const order of orders) {
    try {
      const result = await recordPayment(
        {
          provider: "beacons",
          providerOrderId: order.orderId,
          buyerEmail: normalizeEmail(order.buyerEmail),
          amountCents: order.amountCents,
          currency: order.currency,
          status: order.status,
          purchasedAt: order.purchasedAt,
        },
        { actor, method: "connector_import" },
      );
      outcomes.push({ orderId: order.orderId, result });
    } catch (error) {
      outcomes.push({ orderId: order.orderId, result: null, error: error instanceof Error ? error.message : "Erreur inconnue" });
    }
  }
  await audit(actor, "billing.orders_imported", { type: "import", id: null }, { count: orders.length, errors: outcomes.filter((o) => o.error).length });
  return outcomes;
}
