import { describe, expect, it } from "vitest";
import {
  buildBeaconsCreateParams,
  buildBeaconsPageAppearance,
  buildCheckoutDescriptionHtml,
  type BeaconsSpecInput,
} from "@/features/billing/beacons-product-spec";
import { OFFER } from "@/config/offer";

const base: BeaconsSpecInput = {
  mode: "live",
  appUrl: "https://app.example.test",
  termsUrl: "https://app.example.test/conditions",
  refundPolicyUrl: "https://app.example.test/remboursement",
  images: [{ url: "https://app.example.test/brand/cover-1080.png" }],
  supportEmail: "support@example.test",
};

describe("Beacons product specification", () => {
  it("creates a one-time digital product at 19,99 EUR, never a membership", () => {
    const params = buildBeaconsCreateParams(base);
    expect(params.product_type).toBe("digital-products");
    expect(params.price_minor_units).toBe(1999);
    expect(params.currency).toBe("eur");
    expect(params).not.toHaveProperty("interval");
    expect(params.include_strikethrough_price).toBe(false);
    expect(params).not.toHaveProperty("strikethrough_price_minor_units");
    expect(params).not.toHaveProperty("checkout_reviews");
    expect(params.access_duration_days).toBe(OFFER.durationDays);
    expect(params.cta_text.length).toBeLessThanOrEqual(30);
  });

  it("states the price, the duration and the absence of renewal in the description", () => {
    const html = buildCheckoutDescriptionHtml(base);
    expect(html).toContain("19,99 € pour 30 jours d’accès");
    expect(html).toContain("Paiement unique — aucun renouvellement automatique");
    expect(html).toContain("s’arrête automatiquement au bout de 30 jours");
    // Promises are forbidden; the verb "garantir" only appears in disclaimers
    // ("ne garantit ni ..."), which is why the adjective forms are targeted.
    expect(html).not.toMatch(/gagnant|\bgaranti(e|s|es)?\b|revenus? assurés?|succès assuré/i);
    expect(html).toContain("ne garantit ni");
  });

  it("keeps checkout closed in coming-soon mode", () => {
    const params = buildBeaconsCreateParams({ ...base, mode: "coming_soon" });
    expect(params.waitlist_enabled).toBe(true);
    expect(params.availability).toBe(false);
  });

  it("refuses non-https links", () => {
    expect(() => buildBeaconsCreateParams({ ...base, appUrl: "http://app.example.test" })).toThrow();
    expect(() =>
      buildBeaconsCreateParams({ ...base, images: [{ url: "javascript:alert(1)" }] }),
    ).toThrow();
  });

  it("uses hex colours with readable button text", () => {
    const appearance = buildBeaconsPageAppearance();
    for (const value of Object.values(appearance)) {
      if (value.startsWith("#")) expect(value).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });
});
