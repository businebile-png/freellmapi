/**
 * Fee assumptions used to estimate what the seller keeps from one sale.
 *
 * These figures come from public pages found on 2026-12-05. They could not be
 * opened directly from the build environment (network restricted), so each one
 * is flagged `verified: false` until the owner checks it on the official page.
 * They are estimates for planning only, never shown to buyers.
 */

export type FeeAssumption = {
  label: string;
  /** Percentage as a fraction: 0.09 = 9 %. */
  rate: number;
  /** Fixed part in cents, charged per successful payment. */
  fixedCents: number;
  source: string;
  verified: boolean;
};

export const BEACONS_PLAN_FEES: Record<string, FeeAssumption> = {
  free: {
    label: "Beacons Free (forfait actuel du compte)",
    rate: 0.09,
    fixedCents: 0,
    source: "https://help.beacons.ai/en/articles/4695681",
    verified: false,
  },
  creator: {
    label: "Beacons Creator",
    rate: 0.09,
    fixedCents: 0,
    source: "https://help.beacons.ai/en/articles/4695681",
    verified: false,
  },
  creator_plus: {
    label: "Beacons Creator Plus",
    rate: 0,
    fixedCents: 0,
    source: "https://help.beacons.ai/en/articles/4695681",
    verified: false,
  },
};

export const PROCESSOR_FEES: Record<string, FeeAssumption> = {
  stripe_eea_standard: {
    label: "Stripe, carte standard émise dans l'EEE",
    rate: 0.015,
    fixedCents: 25,
    source: "https://stripe.com/fr/pricing",
    verified: false,
  },
  stripe_international: {
    label: "Stripe, carte émise hors EEE",
    rate: 0.0315,
    fixedCents: 25,
    source: "https://stripe.com/fr/pricing",
    verified: false,
  },
};

export type SaleBreakdown = {
  grossCents: number;
  platformFeeCents: number;
  processorFeeCents: number;
  netCents: number;
};

/** Rounds half away from zero to the nearest cent. */
function roundCents(value: number): number {
  return Math.sign(value) * Math.round(Math.abs(value));
}

/**
 * Estimates the amount kept by the seller for one sale.
 * Both fees are computed on the gross amount, as the public pages describe.
 */
export function estimateSale(
  grossCents: number,
  platform: FeeAssumption,
  processor: FeeAssumption,
): SaleBreakdown {
  if (!Number.isInteger(grossCents) || grossCents < 0) {
    throw new Error("grossCents must be a non-negative integer");
  }
  const platformFeeCents = roundCents(grossCents * platform.rate) + platform.fixedCents;
  const processorFeeCents = roundCents(grossCents * processor.rate) + processor.fixedCents;
  return {
    grossCents,
    platformFeeCents,
    processorFeeCents,
    netCents: grossCents - platformFeeCents - processorFeeCents,
  };
}
