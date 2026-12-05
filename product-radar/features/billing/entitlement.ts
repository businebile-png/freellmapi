/**
 * Pure access rules for the 30-day Premium offer. No database access here, so
 * every state of the lifecycle is covered by fast unit tests.
 *
 * Model: each verified payment creates one access grant (a period). Access is
 * Premium only while a non-revoked grant covers "now" and the account is not
 * suspended. Nothing renews by itself: a period simply ends.
 */
import type { OfferSnapshot, SubscriptionStatus } from "@/database/schema";

export const DAY_MS = 24 * 60 * 60 * 1000;

export type GrantLike = {
  startsAt: Date;
  endsAt: Date;
  revokedAt: Date | null;
};

export type EntitlementInput = {
  now: Date;
  suspended: boolean;
  grants: GrantLike[];
  /** A recorded payment that is not yet verified or not yet linked. */
  hasPendingPayment: boolean;
};

export type Entitlement = {
  status: SubscriptionStatus;
  premium: boolean;
  /** Period covering now (active) or the last finished one (expired). */
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  /** End of the uninterrupted chain of periods, after voluntary repurchases. */
  accessEndsAt: Date | null;
  daysRemaining: number | null;
};

const none = (status: SubscriptionStatus): Entitlement => ({
  status,
  premium: false,
  currentPeriodStart: null,
  currentPeriodEnd: null,
  accessEndsAt: null,
  daysRemaining: null,
});

export function deriveEntitlement({ now, suspended, grants, hasPendingPayment }: EntitlementInput): Entitlement {
  const t = now.getTime();
  const valid = grants
    .filter((g) => g.revokedAt === null)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

  if (suspended) return none("suspended");

  const current = valid.find((g) => g.startsAt.getTime() <= t && t < g.endsAt.getTime());
  if (current) {
    let chainEnd = current.endsAt.getTime();
    for (const g of valid) {
      if (g.startsAt.getTime() <= chainEnd && g.endsAt.getTime() > chainEnd) chainEnd = g.endsAt.getTime();
    }
    return {
      status: "active",
      premium: true,
      currentPeriodStart: current.startsAt,
      currentPeriodEnd: current.endsAt,
      accessEndsAt: new Date(chainEnd),
      daysRemaining: Math.ceil((chainEnd - t) / DAY_MS),
    };
  }

  // A period scheduled later (possible after a refund in the middle of a chain).
  if (valid.some((g) => g.startsAt.getTime() > t) || hasPendingPayment) return none("pending");

  const latest = [...grants].sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())[0];
  if (!latest) return none("none");
  if (latest.revokedAt !== null) return none("cancelled");

  return {
    ...none("expired"),
    currentPeriodStart: latest.startsAt,
    currentPeriodEnd: latest.endsAt,
  };
}

/**
 * Window of the next period: it starts now, or at the end of the access
 * already bought, so a repurchase before expiry never loses days.
 */
export function nextGrantWindow(now: Date, grants: GrantLike[], durationDays: number): { startsAt: Date; endsAt: Date } {
  if (!Number.isInteger(durationDays) || durationDays <= 0) throw new Error("durationDays must be a positive integer");
  const latestEnd = grants
    .filter((g) => g.revokedAt === null && g.endsAt.getTime() > now.getTime())
    .reduce((max, g) => Math.max(max, g.endsAt.getTime()), now.getTime());
  const startsAt = new Date(latestEnd);
  return { startsAt, endsAt: new Date(latestEnd + durationDays * DAY_MS) };
}

export type PaymentCheck =
  | { ok: true }
  | { ok: false; reason: "not_paid" | "amount_mismatch" | "currency_mismatch" };

/** A payment can open access only if it is paid at exactly the offer price. */
export function checkPaymentAgainstOffer(
  payment: { status: string; amountCents: number; currency: string },
  offer: Pick<OfferSnapshot, "priceCents" | "currency">,
): PaymentCheck {
  if (payment.status !== "paid") return { ok: false, reason: "not_paid" };
  if (payment.currency.toUpperCase() !== offer.currency.toUpperCase()) return { ok: false, reason: "currency_mismatch" };
  if (payment.amountCents !== offer.priceCents) return { ok: false, reason: "amount_mismatch" };
  return { ok: true };
}

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  none: "Aucun accès Premium",
  pending: "En attente",
  active: "Actif",
  expired: "Expiré",
  cancelled: "Annulé",
  suspended: "Suspendu",
};
