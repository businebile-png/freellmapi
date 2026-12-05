/**
 * Fee assumptions used to estimate what the seller keeps from one sale.
 *
 * Each figure was read on its official page on the date in `checkedOn`
 * (Beacons article "Beacons Pricing Plans", edited 2026-11-17; Stripe France
 * pricing page). Prices change and an account can have its own terms, so each
 * one stays `confirmedByOwner: false` until the owner confirms it applies to
 * their account (Beacons plan, payment setup). They are estimates for planning
 * only, never shown to buyers.
 */

export type FeeAssumption = {
  label: string;
  /** Percentage as a fraction: 0.09 = 9 %. */
  rate: number;
  /** Fixed part in cents, charged per successful payment. */
  fixedCents: number;
  source: string;
  /** Day the figure was read on the official source page (YYYY-MM-DD). */
  checkedOn: string;
  /** True only once the owner has confirmed the figure applies to their own account. */
  confirmedByOwner: boolean;
};

export const BEACONS_PLAN_FEES: Record<string, FeeAssumption> = {
  free: {
    label: "Beacons Free (forfait actuel du compte)",
    rate: 0.09,
    fixedCents: 0,
    source: "https://help.beacons.ai/en/articles/4695681",
    checkedOn: "2026-12-05",
    confirmedByOwner: false,
  },
  creator: {
    label: "Beacons Creator",
    rate: 0.09,
    fixedCents: 0,
    source: "https://help.beacons.ai/en/articles/4695681",
    checkedOn: "2026-12-05",
    confirmedByOwner: false,
  },
  creator_plus: {
    label: "Beacons Creator Plus",
    rate: 0,
    fixedCents: 0,
    source: "https://help.beacons.ai/en/articles/4695681",
    checkedOn: "2026-12-05",
    confirmedByOwner: false,
  },
};

export const PROCESSOR_FEES: Record<string, FeeAssumption> = {
  stripe_eea_standard: {
    label: "Stripe, carte standard émise dans l'EEE",
    rate: 0.015,
    fixedCents: 25,
    source: "https://stripe.com/fr/pricing",
    checkedOn: "2026-12-05",
    confirmedByOwner: false,
  },
  stripe_eea_premium: {
    label: "Stripe, carte premium émise dans l'EEE",
    rate: 0.028,
    fixedCents: 25,
    source: "https://stripe.com/fr/pricing",
    checkedOn: "2026-12-05",
    confirmedByOwner: false,
  },
  stripe_international: {
    label: "Stripe, carte internationale (hors EEE et Royaume-Uni), sans conversion de devises (+2 % sinon)",
    rate: 0.0315,
    fixedCents: 25,
    source: "https://stripe.com/fr/pricing",
    checkedOn: "2026-12-05",
    confirmedByOwner: false,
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
