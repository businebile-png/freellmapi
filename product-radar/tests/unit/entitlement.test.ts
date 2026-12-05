import { describe, expect, it } from "vitest";
import { checkPaymentAgainstOffer, DAY_MS, deriveEntitlement, nextGrantWindow, type GrantLike } from "@/features/billing/entitlement";

const now = new Date("2026-06-15T12:00:00Z");
const days = (n: number) => new Date(now.getTime() + n * DAY_MS);
const grant = (start: number, end: number, revoked = false): GrantLike => ({
  startsAt: days(start),
  endsAt: days(end),
  revokedAt: revoked ? days(start + 1) : null,
});

describe("entitlement derivation", () => {
  it("has no Premium access without any purchase", () => {
    expect(deriveEntitlement({ now, suspended: false, grants: [], hasPendingPayment: false })).toMatchObject({ status: "none", premium: false });
  });

  it("is pending while a recorded payment awaits verification", () => {
    expect(deriveEntitlement({ now, suspended: false, grants: [], hasPendingPayment: true })).toMatchObject({ status: "pending", premium: false });
  });

  it("is active inside a 30-day period and counts the remaining days", () => {
    const e = deriveEntitlement({ now, suspended: false, grants: [grant(-10, 20)], hasPendingPayment: false });
    expect(e).toMatchObject({ status: "active", premium: true, daysRemaining: 20 });
  });

  it("expires exactly at the end of the period, without renewal", () => {
    const atEnd = deriveEntitlement({ now: days(20), suspended: false, grants: [grant(-10, 20)], hasPendingPayment: false });
    expect(atEnd).toMatchObject({ status: "expired", premium: false });
    expect(atEnd.currentPeriodEnd?.toISOString()).toBe(days(20).toISOString());
  });

  it("is cancelled when the latest period was revoked after a refund", () => {
    expect(deriveEntitlement({ now, suspended: false, grants: [grant(-5, 25, true)], hasPendingPayment: false })).toMatchObject({ status: "cancelled", premium: false });
  });

  it("never grants access to a suspended account, even with a valid period", () => {
    expect(deriveEntitlement({ now, suspended: true, grants: [grant(-5, 25)], hasPendingPayment: false })).toMatchObject({ status: "suspended", premium: false });
  });

  it("chains a voluntary repurchase after the current period", () => {
    const e = deriveEntitlement({ now, suspended: false, grants: [grant(-10, 20), grant(20, 50)], hasPendingPayment: false });
    expect(e.accessEndsAt?.toISOString()).toBe(days(50).toISOString());
    expect(e.daysRemaining).toBe(50);
  });
});

describe("next period window", () => {
  it("starts now when nothing is active", () => {
    const w = nextGrantWindow(now, [grant(-60, -30)], 30);
    expect(w.startsAt.toISOString()).toBe(now.toISOString());
    expect(w.endsAt.toISOString()).toBe(days(30).toISOString());
  });

  it("starts at the end of the access already bought, so no day is lost", () => {
    const w = nextGrantWindow(now, [grant(-10, 20)], 30);
    expect(w.startsAt.toISOString()).toBe(days(20).toISOString());
    expect(w.endsAt.toISOString()).toBe(days(50).toISOString());
  });

  it("ignores revoked periods and rejects invalid durations", () => {
    expect(nextGrantWindow(now, [grant(-10, 20, true)], 30).startsAt.toISOString()).toBe(now.toISOString());
    expect(() => nextGrantWindow(now, [], 0)).toThrow();
    expect(() => nextGrantWindow(now, [], 1.5)).toThrow();
  });
});

describe("payment check against the offer", () => {
  const offer = { priceCents: 1999, currency: "EUR" };
  it("accepts only a paid payment of exactly 19,99 EUR", () => {
    expect(checkPaymentAgainstOffer({ status: "paid", amountCents: 1999, currency: "eur" }, offer)).toEqual({ ok: true });
    expect(checkPaymentAgainstOffer({ status: "pending", amountCents: 1999, currency: "EUR" }, offer)).toEqual({ ok: false, reason: "not_paid" });
    expect(checkPaymentAgainstOffer({ status: "paid", amountCents: 1499, currency: "EUR" }, offer)).toEqual({ ok: false, reason: "amount_mismatch" });
    expect(checkPaymentAgainstOffer({ status: "paid", amountCents: 1999, currency: "USD" }, offer)).toEqual({ ok: false, reason: "currency_mismatch" });
  });
});
