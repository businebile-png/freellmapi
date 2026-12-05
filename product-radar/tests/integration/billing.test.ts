import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { OFFER } from "@/config/offer";
import { db } from "@/database/client";
import { accessGrants, alerts, payments, subscriptions, user } from "@/database/schema";
import { importBeaconsOrders } from "@/services/admin";
import {
  expireDueSubscriptions,
  getEntitlement,
  onEmailVerified,
  recordPayment,
  refundPayment,
  setSuspension,
  tryActivatePayment,
} from "@/services/billing/billing-service";
import { createUser, DAY, hasTestDatabase, resetDatabase } from "../support/db";

const admin = { id: "admin-test", role: "admin" };
let orderCounter = 0;

function order(email: string, overrides: Partial<Parameters<typeof recordPayment>[0]> = {}) {
  orderCounter += 1;
  return {
    provider: "beacons" as const,
    providerOrderId: `ORDER-${orderCounter}`,
    buyerEmail: email,
    amountCents: OFFER.priceCents,
    currency: OFFER.currency,
    status: "paid" as const,
    purchasedAt: new Date(),
    ...overrides,
  };
}

describe.skipIf(!hasTestDatabase)("30-day access lifecycle (PostgreSQL)", () => {
  beforeEach(async () => {
    await resetDatabase();
    await db.insert(user).values({ id: admin.id, name: "Admin", email: "admin@example.test", emailVerified: true, role: "admin" });
  });

  it("activates 30 days for a verified buyer whose payment matches the offer", async () => {
    const buyer = await createUser({ verified: true });
    const before = Date.now();
    const result = await recordPayment(order(buyer.email), { actor: admin, method: "admin_manual" });
    expect(result.activation?.outcome).toBe("activated");
    const entitlement = await getEntitlement(buyer.id);
    expect(entitlement.status).toBe("active");
    expect(entitlement.premium).toBe(true);
    const span = entitlement.accessEndsAt!.getTime() - entitlement.currentPeriodStart!.getTime();
    expect(span).toBe(OFFER.durationDays * DAY);
    expect(entitlement.currentPeriodStart!.getTime()).toBeGreaterThanOrEqual(before - 1000);
    const [alert] = await db.select().from(alerts).where(eq(alerts.userId, buyer.id));
    expect(alert.title).toBe("Accès Premium activé");
    expect(alert.body).toContain("Aucun renouvellement automatique");
  });

  it("freezes the offer terms on the payment", async () => {
    const buyer = await createUser();
    const { paymentId } = await recordPayment(order(buyer.email), { actor: admin, method: "admin_manual" });
    const [p] = await db.select().from(payments).where(eq(payments.id, paymentId));
    expect(p.offerSnapshot).toMatchObject({ priceCents: OFFER.priceCents, currency: OFFER.currency, durationDays: OFFER.durationDays, autoRenew: false });
  });

  it("stacks a voluntary repurchase after the current period", async () => {
    const buyer = await createUser();
    await recordPayment(order(buyer.email), { actor: admin, method: "admin_manual" });
    const second = await recordPayment(order(buyer.email), { actor: admin, method: "admin_manual" });
    expect(second.activation).toMatchObject({ outcome: "activated", extended: true });
    const grants = await db.select().from(accessGrants).where(eq(accessGrants.userId, buyer.id));
    expect(grants).toHaveLength(2);
    const [first, next] = grants.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    expect(next.startsAt.getTime()).toBe(first.endsAt.getTime());
    const entitlement = await getEntitlement(buyer.id);
    expect(entitlement.accessEndsAt!.getTime() - first.startsAt.getTime()).toBe(2 * OFFER.durationDays * DAY);
  });

  it("never opens access when the amount or the currency differs from the offer", async () => {
    const buyer = await createUser();
    const wrongAmount = await recordPayment(order(buyer.email, { amountCents: OFFER.priceCents - 1 }), { actor: admin, method: "admin_manual" });
    expect(wrongAmount.activation).toMatchObject({ outcome: "needs_review" });
    const wrongCurrency = await recordPayment(order(buyer.email, { currency: "USD" }), { actor: admin, method: "admin_manual" });
    expect(wrongCurrency.activation).toMatchObject({ outcome: "needs_review" });
    const entitlement = await getEntitlement(buyer.id);
    expect(entitlement.premium).toBe(false);
    expect(entitlement.status).toBe("pending");
  });

  it("does not activate a pending or failed payment", async () => {
    const buyer = await createUser();
    const pending = await recordPayment(order(buyer.email, { status: "pending" }), { actor: admin, method: "admin_manual" });
    expect(pending.activation).toBeNull();
    expect((await getEntitlement(buyer.id)).premium).toBe(false);
  });

  it("ignores a duplicate order identifier", async () => {
    const buyer = await createUser();
    const first = order(buyer.email);
    await recordPayment(first, { actor: admin, method: "admin_manual" });
    const again = await recordPayment(first, { actor: admin, method: "admin_manual" });
    expect(again.duplicate).toBe(true);
    expect(await db.select().from(accessGrants).where(eq(accessGrants.userId, buyer.id))).toHaveLength(1);
  });

  it("waits for e-mail verification, then activates on its own", async () => {
    const buyer = await createUser({ verified: false });
    const result = await recordPayment(order(buyer.email), { actor: admin, method: "admin_manual" });
    expect(result.activation).toMatchObject({ outcome: "needs_review", reason: "email_unverified" });
    expect((await getEntitlement(buyer.id)).premium).toBe(false);
    await db.update(user).set({ emailVerified: true }).where(eq(user.id, buyer.id));
    await onEmailVerified({ id: buyer.id, email: buyer.email });
    expect((await getEntitlement(buyer.id)).status).toBe("active");
  });

  it("lets an administrator confirm the identity of an unverified account with a note", async () => {
    const buyer = await createUser({ verified: false });
    const { paymentId } = await recordPayment(order(buyer.email), { actor: admin, method: "admin_manual" });
    const outcome = await tryActivatePayment(paymentId, { actor: admin, identityConfirmationNote: "Courriel de confirmation reçu depuis l’adresse d’achat" });
    expect(outcome.outcome).toBe("activated");
    const [p] = await db.select().from(payments).where(eq(payments.id, paymentId));
    expect(p.reviewReason).toContain("identity_confirmed");
  });

  it("keeps an order for an e-mail without account until the account exists and is verified", async () => {
    const result = await recordPayment(order("futur.client@example.test"), { actor: admin, method: "admin_manual" });
    expect(result.activation).toMatchObject({ outcome: "awaiting_account" });
    const buyer = await createUser({ email: "futur.client@example.test", verified: true });
    expect((await getEntitlement(buyer.id)).status).toBe("active");
  });

  it("revokes access after a refund", async () => {
    const buyer = await createUser();
    const { paymentId } = await recordPayment(order(buyer.email), { actor: admin, method: "admin_manual" });
    await refundPayment(paymentId, { actor: admin, note: "Remboursement demandé" });
    const entitlement = await getEntitlement(buyer.id);
    expect(entitlement.premium).toBe(false);
    expect(entitlement.status).toBe("cancelled");
  });

  it("suspends and restores access", async () => {
    const buyer = await createUser();
    await recordPayment(order(buyer.email), { actor: admin, method: "admin_manual" });
    await setSuspension(buyer.id, { actor: admin, suspended: true, reason: "Fraude suspectée" });
    expect((await getEntitlement(buyer.id)).status).toBe("suspended");
    await setSuspension(buyer.id, { actor: admin, suspended: false, reason: "Vérification faite" });
    expect((await getEntitlement(buyer.id)).status).toBe("active");
  });

  it("expires access after 30 days without any renewal", async () => {
    const buyer = await createUser();
    await recordPayment(order(buyer.email), { actor: admin, method: "admin_manual" });
    const later = new Date(Date.now() + (OFFER.durationDays + 1) * DAY);
    expect((await getEntitlement(buyer.id, later)).status).toBe("expired");
    const result = await expireDueSubscriptions(later);
    expect(result.expired).toBe(1);
    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, buyer.id));
    expect(sub.status).toBe("expired");
    expect(await db.select().from(payments).where(eq(payments.buyerEmail, buyer.email))).toHaveLength(1);
  });

  it("imports Beacons orders idempotently", async () => {
    const buyer = await createUser();
    const payload = {
      orders: [{ orderId: "BCN-1", buyerEmail: buyer.email.toUpperCase(), amountCents: OFFER.priceCents, currency: "eur", status: "paid", purchasedAt: new Date().toISOString() }],
    };
    const first = await importBeaconsOrders(payload, null);
    expect(first[0].result?.activation?.outcome).toBe("activated");
    const second = await importBeaconsOrders(payload, null);
    expect(second[0].result?.duplicate).toBe(true);
    expect(await db.select().from(accessGrants)).toHaveLength(1);
  });
});
