/**
 * Premium access lifecycle backed by PostgreSQL.
 *
 * Guarantees:
 * - access is opened only from a payment recorded by an administrator or by
 *   the token-protected import of orders read from Beacons, never from a page
 *   the buyer can reach;
 * - one payment opens at most one period (unique access_grants.payment_id and
 *   a row lock on the payment);
 * - the amount and currency must match the offer frozen in the payment;
 * - every change writes a subscription event and an audit entry.
 */
import { and, desc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { OFFER } from "@/config/offer";
import { db, type Executor, type Transaction } from "@/database/client";
import {
  accessGrants,
  alerts,
  payments,
  subscriptionEvents,
  subscriptions,
  user,
  type OfferSnapshot,
  type SubscriptionStatus,
} from "@/database/schema";
import {
  checkPaymentAgainstOffer,
  deriveEntitlement,
  nextGrantWindow,
  type Entitlement,
} from "@/features/billing/entitlement";
import { formatDate } from "@/lib/format";
import { audit, type AuditActor } from "@/services/audit";

export class BillingError extends Error {
  constructor(public readonly code: string, message?: string) {
    super(message ?? code);
    this.name = "BillingError";
  }
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function currentOfferSnapshot(): OfferSnapshot {
  return {
    code: OFFER.code,
    name: OFFER.name,
    priceCents: OFFER.priceCents,
    currency: OFFER.currency,
    durationDays: OFFER.durationDays,
    autoRenew: false,
  };
}

async function ensureSubscriptionRow(userId: string, executor: Executor): Promise<void> {
  await executor.insert(subscriptions).values({ userId }).onConflictDoNothing();
}

async function loadEntitlement(userId: string, executor: Executor, now: Date): Promise<Entitlement> {
  const [sub] = await executor
    .select({ suspendedAt: subscriptions.suspendedAt })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  const grants = await executor
    .select({ startsAt: accessGrants.startsAt, endsAt: accessGrants.endsAt, revokedAt: accessGrants.revokedAt })
    .from(accessGrants)
    .where(eq(accessGrants.userId, userId));
  const pending = await executor
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        eq(payments.userId, userId),
        or(
          eq(payments.status, "pending"),
          and(eq(payments.status, "paid"), inArray(payments.reviewStatus, ["needs_review", "awaiting_account"])),
        ),
      ),
    )
    .limit(1);
  return deriveEntitlement({ now, suspended: Boolean(sub?.suspendedAt), grants, hasPendingPayment: pending.length > 0 });
}

/** Authoritative access check, recomputed from the stored periods. */
export async function getEntitlement(userId: string, now = new Date(), executor: Executor = db): Promise<Entitlement> {
  return loadEntitlement(userId, executor, now);
}

/** Recomputes the cached state; returns the previous and new status. */
async function syncSubscription(
  userId: string,
  tx: Executor,
  now = new Date(),
): Promise<{ before: SubscriptionStatus; after: Entitlement }> {
  await ensureSubscriptionRow(userId, tx);
  const [row] = await tx.select({ status: subscriptions.status }).from(subscriptions).where(eq(subscriptions.userId, userId));
  const after = await loadEntitlement(userId, tx, now);
  await tx
    .update(subscriptions)
    .set({
      status: after.status,
      currentPeriodStart: after.currentPeriodStart,
      currentPeriodEnd: after.accessEndsAt ?? after.currentPeriodEnd,
      updatedAt: now,
    })
    .where(eq(subscriptions.userId, userId));
  return { before: row?.status ?? "none", after };
}

async function addEvent(
  tx: Executor,
  event: {
    userId: string;
    kind: string;
    fromStatus?: SubscriptionStatus | null;
    toStatus?: SubscriptionStatus | null;
    paymentId?: string | null;
    actorId?: string | null;
    note?: string | null;
  },
) {
  await tx.insert(subscriptionEvents).values({
    userId: event.userId,
    kind: event.kind,
    fromStatus: event.fromStatus ?? null,
    toStatus: event.toStatus ?? null,
    paymentId: event.paymentId ?? null,
    actorId: event.actorId ?? null,
    note: event.note ?? null,
  });
}

export type ActivationOutcome =
  | { outcome: "activated"; userId: string; startsAt: Date; endsAt: Date; extended: boolean }
  | { outcome: "already_activated" | "rejected" | "not_paid" | "refunded" }
  | { outcome: "awaiting_account" }
  | { outcome: "needs_review"; reason: string };

/**
 * Opens a 30-day period for a recorded, paid payment, if every check passes.
 * `identityConfirmationNote` lets an administrator confirm, after checking,
 * that an account whose e-mail is not verified belongs to the buyer.
 */
export async function tryActivatePayment(
  paymentId: string,
  options: { actor: AuditActor; identityConfirmationNote?: string } = { actor: null },
): Promise<ActivationOutcome> {
  return db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!p) throw new BillingError("payment_not_found");

    const [existingGrant] = await tx.select({ id: accessGrants.id }).from(accessGrants).where(eq(accessGrants.paymentId, p.id));
    if (existingGrant || p.reviewStatus === "activated") return { outcome: "already_activated" };
    if (p.reviewStatus === "rejected") return { outcome: "rejected" };
    if (p.status === "refunded") return { outcome: "refunded" };

    const now = new Date();
    const check = checkPaymentAgainstOffer(p, p.offerSnapshot);
    if (!check.ok) {
      if (check.reason === "not_paid") return { outcome: "not_paid" };
      await tx
        .update(payments)
        .set({ reviewStatus: "needs_review", reviewReason: check.reason, updatedAt: now })
        .where(eq(payments.id, p.id));
      await audit(options.actor, "billing.payment_needs_review", { type: "payment", id: p.id }, { reason: check.reason }, tx);
      if (p.userId) {
        const { before, after } = await syncSubscription(p.userId, tx, now);
        await addEvent(tx, { userId: p.userId, kind: "payment_needs_review", fromStatus: before, toStatus: after.status, paymentId: p.id, actorId: options.actor?.id, note: check.reason });
      }
      return { outcome: "needs_review", reason: check.reason };
    }

    const [account] = await tx
      .select({ id: user.id, emailVerified: user.emailVerified })
      .from(user)
      .where(sql`lower(${user.email}) = ${normalizeEmail(p.buyerEmail)}`);

    if (!account) {
      await tx.update(payments).set({ reviewStatus: "awaiting_account", reviewReason: null, updatedAt: now }).where(eq(payments.id, p.id));
      return { outcome: "awaiting_account" };
    }

    const note = options.identityConfirmationNote?.trim();
    if (!account.emailVerified && !note) {
      await tx
        .update(payments)
        .set({ userId: account.id, reviewStatus: "needs_review", reviewReason: "email_unverified", updatedAt: now })
        .where(eq(payments.id, p.id));
      const { before, after } = await syncSubscription(account.id, tx, now);
      await addEvent(tx, { userId: account.id, kind: "payment_needs_review", fromStatus: before, toStatus: after.status, paymentId: p.id, actorId: options.actor?.id, note: "email_unverified" });
      return { outcome: "needs_review", reason: "email_unverified" };
    }

    // Serialise activations of the same account.
    await ensureSubscriptionRow(account.id, tx);
    await tx.select({ userId: subscriptions.userId }).from(subscriptions).where(eq(subscriptions.userId, account.id)).for("update");

    const grants = await tx
      .select({ startsAt: accessGrants.startsAt, endsAt: accessGrants.endsAt, revokedAt: accessGrants.revokedAt })
      .from(accessGrants)
      .where(eq(accessGrants.userId, account.id));
    const window = nextGrantWindow(now, grants, p.offerSnapshot.durationDays);
    const extended = window.startsAt.getTime() > now.getTime();

    await tx.insert(accessGrants).values({ userId: account.id, paymentId: p.id, startsAt: window.startsAt, endsAt: window.endsAt });
    await tx
      .update(payments)
      .set({
        userId: account.id,
        reviewStatus: "activated",
        reviewReason: note ? `identity_confirmed: ${note}` : null,
        verifiedAt: now,
        verifiedBy: options.actor?.id ?? null,
        updatedAt: now,
      })
      .where(eq(payments.id, p.id));

    const { before, after } = await syncSubscription(account.id, tx, now);
    await addEvent(tx, {
      userId: account.id,
      kind: extended ? "extended" : "activated",
      fromStatus: before,
      toStatus: after.status,
      paymentId: p.id,
      actorId: options.actor?.id,
      note: note ? `Identité confirmée : ${note}` : null,
    });
    await audit(
      options.actor,
      "billing.access_granted",
      { type: "payment", id: p.id },
      { userId: account.id, startsAt: window.startsAt.toISOString(), endsAt: window.endsAt.toISOString(), identityConfirmed: Boolean(note) },
      tx,
    );
    await tx
      .insert(alerts)
      .values({
        userId: account.id,
        kind: "billing",
        title: extended ? "30 jours ajoutés à votre accès Premium" : "Accès Premium activé",
        body: `Votre accès Premium est actif jusqu’au ${formatDate(after.accessEndsAt)}. Aucun renouvellement automatique : l’accès s’arrêtera à cette date.`,
        dedupeKey: `grant:${p.id}`,
      })
      .onConflictDoNothing();

    return { outcome: "activated", userId: account.id, startsAt: window.startsAt, endsAt: window.endsAt, extended };
  });
}

export const paymentInputSchema = z.object({
  provider: z.enum(["beacons", "manual"]),
  providerOrderId: z.string().trim().min(1).max(200),
  buyerEmail: z.email().max(320).transform(normalizeEmail),
  amountCents: z.number().int().positive().max(10_000_000),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((value) => value.toUpperCase()),
  status: z.enum(["pending", "paid", "failed", "refunded"]),
  purchasedAt: z.coerce.date(),
});
export type PaymentInput = z.input<typeof paymentInputSchema>;

export type RecordOutcome = {
  paymentId: string;
  duplicate: boolean;
  activation: ActivationOutcome | null;
};

/** Records an order (manual entry or verified import), then tries to open access. */
export async function recordPayment(
  input: PaymentInput,
  options: { actor: AuditActor; method: "admin_manual" | "connector_import" },
): Promise<RecordOutcome> {
  const data = paymentInputSchema.parse(input);
  const [inserted] = await db
    .insert(payments)
    .values({
      ...data,
      offerSnapshot: currentOfferSnapshot(),
      verificationMethod: options.method,
    })
    .onConflictDoNothing({ target: [payments.provider, payments.providerOrderId] })
    .returning({ id: payments.id });

  if (!inserted) {
    const [existing] = await db
      .select({ id: payments.id, status: payments.status })
      .from(payments)
      .where(and(eq(payments.provider, data.provider), eq(payments.providerOrderId, data.providerOrderId)));
    if (!existing) throw new BillingError("payment_conflict");
    if (data.status === "refunded" && existing.status !== "refunded") {
      await refundPayment(existing.id, { actor: options.actor, note: "Remboursement constaté lors d’un import" });
    }
    return { paymentId: existing.id, duplicate: true, activation: null };
  }

  await audit(options.actor, "billing.payment_recorded", { type: "payment", id: inserted.id }, {
    provider: data.provider,
    providerOrderId: data.providerOrderId,
    amountCents: data.amountCents,
    currency: data.currency,
    status: data.status,
    method: options.method,
  });

  const [account] = await db.select({ id: user.id }).from(user).where(sql`lower(${user.email}) = ${data.buyerEmail}`);
  if (account) {
    await db.transaction(async (tx) => {
      await tx.update(payments).set({ userId: account.id }).where(eq(payments.id, inserted.id));
      const { before, after } = await syncSubscription(account.id, tx);
      await addEvent(tx, { userId: account.id, kind: data.status === "failed" ? "payment_failed" : "payment_recorded", fromStatus: before, toStatus: after.status, paymentId: inserted.id, actorId: options.actor?.id });
    });
  }

  const activation = data.status === "paid" ? await tryActivatePayment(inserted.id, { actor: options.actor }) : null;
  return { paymentId: inserted.id, duplicate: false, activation };
}

export async function refundPayment(paymentId: string, options: { actor: AuditActor; note?: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!p) throw new BillingError("payment_not_found");
    if (p.status === "refunded") return;
    const now = new Date();
    await tx.update(payments).set({ status: "refunded", reviewReason: options.note ?? p.reviewReason, updatedAt: now }).where(eq(payments.id, p.id));
    await tx
      .update(accessGrants)
      .set({ revokedAt: now, revokedReason: "refund" })
      .where(and(eq(accessGrants.paymentId, p.id), isNull(accessGrants.revokedAt)));
    await audit(options.actor, "billing.payment_refunded", { type: "payment", id: p.id }, { note: options.note ?? null }, tx);
    if (p.userId) {
      const { before, after } = await syncSubscription(p.userId, tx, now);
      await addEvent(tx, { userId: p.userId, kind: "refunded", fromStatus: before, toStatus: after.status, paymentId: p.id, actorId: options.actor?.id, note: options.note });
      await tx
        .insert(alerts)
        .values({
          userId: p.userId,
          kind: "billing",
          title: "Paiement remboursé",
          body: after.premium
            ? `Le paiement remboursé a été retiré. Votre accès Premium reste actif jusqu’au ${formatDate(after.accessEndsAt)} grâce à un autre achat.`
            : "Le paiement a été remboursé et la période d’accès correspondante a été annulée.",
          dedupeKey: `refund:${p.id}`,
        })
        .onConflictDoNothing();
    }
  });
}

export async function rejectPayment(paymentId: string, options: { actor: AuditActor; note: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!p) throw new BillingError("payment_not_found");
    if (p.reviewStatus === "activated") throw new BillingError("payment_already_activated", "Un paiement activé se traite par remboursement.");
    await tx.update(payments).set({ reviewStatus: "rejected", reviewReason: options.note, updatedAt: new Date() }).where(eq(payments.id, p.id));
    await audit(options.actor, "billing.payment_rejected", { type: "payment", id: p.id }, { note: options.note }, tx);
    if (p.userId) {
      const { before, after } = await syncSubscription(p.userId, tx);
      await addEvent(tx, { userId: p.userId, kind: "payment_rejected", fromStatus: before, toStatus: after.status, paymentId: p.id, actorId: options.actor?.id, note: options.note });
    }
  });
}

export async function markPaymentFailed(paymentId: string, options: { actor: AuditActor; note?: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!p) throw new BillingError("payment_not_found");
    if (p.reviewStatus === "activated") throw new BillingError("payment_already_activated");
    await tx.update(payments).set({ status: "failed", updatedAt: new Date() }).where(eq(payments.id, p.id));
    await audit(options.actor, "billing.payment_failed", { type: "payment", id: p.id }, { note: options.note ?? null }, tx);
    if (p.userId) {
      const { before, after } = await syncSubscription(p.userId, tx);
      await addEvent(tx, { userId: p.userId, kind: "payment_failed", fromStatus: before, toStatus: after.status, paymentId: p.id, actorId: options.actor?.id, note: options.note });
    }
  });
}

export async function setSuspension(
  userId: string,
  options: { actor: AuditActor; suspended: boolean; reason: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    await ensureSubscriptionRow(userId, tx);
    const now = new Date();
    await tx
      .update(subscriptions)
      .set(options.suspended ? { suspendedAt: now, suspendedReason: options.reason } : { suspendedAt: null, suspendedReason: null })
      .where(eq(subscriptions.userId, userId));
    const { before, after } = await syncSubscription(userId, tx, now);
    await addEvent(tx, { userId, kind: options.suspended ? "suspended" : "unsuspended", fromStatus: before, toStatus: after.status, actorId: options.actor?.id, note: options.reason });
    await audit(options.actor, options.suspended ? "billing.user_suspended" : "billing.user_unsuspended", { type: "user", id: userId }, { reason: options.reason }, tx);
  });
}

/** Scheduled job: records the end of periods that have finished. */
export async function expireDueSubscriptions(now = new Date()): Promise<{ checked: number; expired: number }> {
  const due = await db
    .select({ userId: subscriptions.userId })
    .from(subscriptions)
    .where(and(eq(subscriptions.status, "active"), lte(subscriptions.currentPeriodEnd, now)));
  let expired = 0;
  for (const { userId } of due) {
    await db.transaction(async (tx: Transaction) => {
      const { before, after } = await syncSubscription(userId, tx, now);
      if (before !== after.status) {
        expired += after.status === "expired" ? 1 : 0;
        await addEvent(tx, { userId, kind: after.status === "expired" ? "expired" : "status_changed", fromStatus: before, toStatus: after.status });
        if (after.status === "expired") {
          await tx
            .insert(alerts)
            .values({
              userId,
              kind: "billing",
              title: "Accès Premium terminé",
              body: "Votre période de 30 jours est terminée. Aucun prélèvement n’a eu lieu. Vous pouvez racheter 30 jours si vous le souhaitez.",
              dedupeKey: `expired:${after.currentPeriodEnd?.toISOString() ?? now.toISOString()}`,
            })
            .onConflictDoNothing();
        }
      }
    });
  }
  return { checked: due.length, expired };
}

/** Better Auth hook: a new account picks up orders recorded before it existed. */
export async function onUserCreated(created: { id: string; email: string; emailVerified: boolean }): Promise<void> {
  await ensureSubscriptionRow(created.id, db);
  const linked = await db
    .update(payments)
    .set({ userId: created.id, updatedAt: new Date() })
    .where(and(sql`lower(${payments.buyerEmail}) = ${normalizeEmail(created.email)}`, isNull(payments.userId)))
    .returning({ id: payments.id, status: payments.status, reviewStatus: payments.reviewStatus });
  for (const payment of linked) {
    if (payment.status === "paid" && payment.reviewStatus === "awaiting_account") {
      await tryActivatePayment(payment.id, { actor: null });
    }
  }
  if (linked.length > 0) await db.transaction((tx) => syncSubscription(created.id, tx));
}

/** Better Auth hook: once the e-mail is verified, waiting orders are activated. */
export async function onEmailVerified(verified: { id: string; email: string }): Promise<void> {
  const waiting = await db
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        sql`lower(${payments.buyerEmail}) = ${normalizeEmail(verified.email)}`,
        eq(payments.status, "paid"),
        or(
          eq(payments.reviewStatus, "awaiting_account"),
          and(eq(payments.reviewStatus, "needs_review"), eq(payments.reviewReason, "email_unverified")),
        ),
      ),
    );
  for (const payment of waiting) await tryActivatePayment(payment.id, { actor: null });
}

/**
 * What a customer sees about their own access: payments attached to the
 * account, access periods and status changes. Internal notes are left out.
 */
export async function accountBillingView(userId: string) {
  const [paymentRows, grantRows, eventRows] = await Promise.all([
    db
      .select({
        id: payments.id,
        provider: payments.provider,
        providerOrderId: payments.providerOrderId,
        amountCents: payments.amountCents,
        currency: payments.currency,
        status: payments.status,
        reviewStatus: payments.reviewStatus,
        reviewReason: payments.reviewReason,
        purchasedAt: payments.purchasedAt,
      })
      .from(payments)
      .where(eq(payments.userId, userId))
      .orderBy(desc(payments.purchasedAt)),
    db
      .select({ id: accessGrants.id, paymentId: accessGrants.paymentId, startsAt: accessGrants.startsAt, endsAt: accessGrants.endsAt, revokedAt: accessGrants.revokedAt })
      .from(accessGrants)
      .where(eq(accessGrants.userId, userId))
      .orderBy(desc(accessGrants.startsAt)),
    db
      .select({ id: subscriptionEvents.id, kind: subscriptionEvents.kind, fromStatus: subscriptionEvents.fromStatus, toStatus: subscriptionEvents.toStatus, createdAt: subscriptionEvents.createdAt })
      .from(subscriptionEvents)
      .where(eq(subscriptionEvents.userId, userId))
      .orderBy(desc(subscriptionEvents.createdAt))
      .limit(30),
  ]);
  return { payments: paymentRows, grants: grantRows, events: eventRows };
}
