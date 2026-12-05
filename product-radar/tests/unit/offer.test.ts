import { describe, expect, it } from "vitest";
import {
  formatPrice,
  OFFER,
  OFFER_CURRENCY_LOWER,
  OFFER_HEADLINE,
  OFFER_PAYMENT_NOTICE,
  OFFER_PRICE_LABEL,
} from "@/config/offer";
import { BEACONS_PLAN_FEES, estimateSale, PROCESSOR_FEES } from "@/config/fees";

const NBSP = " ";

describe("offer configuration", () => {
  it("is a single 19,99 EUR payment for 30 days with no automatic renewal", () => {
    expect(OFFER.priceCents).toBe(1999);
    expect(OFFER.currency).toBe("EUR");
    expect(OFFER.durationDays).toBe(30);
    expect(OFFER.paymentType).toBe("one_time");
    expect(OFFER.autoRenew).toBe(false);
    expect(OFFER_CURRENCY_LOWER).toBe("eur");
  });

  it("formats the price the French way with a no-break space", () => {
    expect(OFFER_PRICE_LABEL).toBe(`19,99${NBSP}€`);
    expect(OFFER_HEADLINE).toBe(`19,99${NBSP}€ pour 30 jours d’accès`);
    expect(OFFER_PAYMENT_NOTICE).toBe("Paiement unique — aucun renouvellement automatique");
  });

  it("refuses non-integer amounts instead of rounding silently", () => {
    expect(() => formatPrice(19.99)).toThrow();
    expect(formatPrice(0)).toBe(`0,00${NBSP}€`);
    expect(formatPrice(123456)).toContain("234,56");
  });
});

describe("fee estimates", () => {
  it("computes the Free plan and Stripe EEA standard estimate for one sale", () => {
    const sale = estimateSale(1999, BEACONS_PLAN_FEES.free, PROCESSOR_FEES.stripe_eea_standard);
    // 9 % of 19,99 = 1,7991 -> 1,80 ; 1,5 % of 19,99 = 0,29985 -> 0,30 + 0,25
    expect(sale).toEqual({
      grossCents: 1999,
      platformFeeCents: 180,
      processorFeeCents: 55,
      netCents: 1764,
    });
  });

  it("computes the Creator Plus estimate (no platform fee)", () => {
    const sale = estimateSale(1999, BEACONS_PLAN_FEES.creator_plus, PROCESSOR_FEES.stripe_eea_standard);
    expect(sale.platformFeeCents).toBe(0);
    expect(sale.netCents).toBe(1944);
  });

  it("computes the Free plan estimate with a premium EEA card", () => {
    const sale = estimateSale(1999, BEACONS_PLAN_FEES.free, PROCESSOR_FEES.stripe_eea_premium);
    // 2,8 % of 19,99 = 0,55972 -> 0,56 + 0,25
    expect(sale.processorFeeCents).toBe(81);
    expect(sale.netCents).toBe(1738);
  });

  it("dates every fee against its official page and leaves owner confirmation pending", () => {
    for (const fee of [...Object.values(BEACONS_PLAN_FEES), ...Object.values(PROCESSOR_FEES)]) {
      expect(fee.source).toMatch(/^https:\/\/(help\.beacons\.ai|stripe\.com)\//);
      expect(fee.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(fee.confirmedByOwner).toBe(false);
    }
  });
});
