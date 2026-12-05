/**
 * Single source of truth for the commercial offer.
 *
 * Every page, e-mail, export, admin screen and the Beacons product
 * specification reads the price from here. Changing the price is a code change
 * reviewed in Git. A price change never alters payments already recorded: each
 * payment and each access period stores its own amount and currency snapshot.
 */

export const OFFER = {
  code: "premium_30d",
  name: "PRODUCT RADAR PREMIUM",
  shortName: "Premium",
  /** Amount in minor units (cents). 1999 = 19,99 EUR. */
  priceCents: 1999,
  currency: "EUR",
  /** Access length, counted from the activation that follows a verified payment. */
  durationDays: 30,
  /** One single payment. There is no recurring billing of any kind. */
  paymentType: "one_time",
  autoRenew: false,
  /** A new voluntary payment adds another period of the same length. */
  renewal: "manual_repurchase",
} as const;

export type Offer = typeof OFFER;

const NARROW_NBSP = " ";
const NBSP = " ";

/**
 * Formats an amount in minor units for display, French by default.
 * The narrow no-break space produced by Intl is replaced by a regular
 * no-break space so the same string renders in every font and in PDF exports.
 */
export function formatPrice(
  cents: number,
  currency: string = OFFER.currency,
  locale: string = "fr-FR",
): string {
  if (!Number.isInteger(cents)) {
    throw new Error("Amounts must be integers in minor units");
  }
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(cents / 100)
    .replaceAll(NARROW_NBSP, NBSP);
}

/** "19,99 €" */
export const OFFER_PRICE_LABEL = formatPrice(OFFER.priceCents);

/** "19,99 € pour 30 jours d'accès" */
export const OFFER_HEADLINE = `${OFFER_PRICE_LABEL} pour ${OFFER.durationDays} jours d’accès`;

/** Mandatory wording requested by the owner, kept verbatim. */
export const OFFER_PAYMENT_NOTICE =
  "Paiement unique — aucun renouvellement automatique";

export const OFFER_EXPIRY_NOTICE = `L’accès Premium commence à l’activation, après vérification du paiement, et s’arrête automatiquement au bout de ${OFFER.durationDays} jours. Aucun prélèvement n’a lieu ensuite. Pour continuer, vous pouvez acheter volontairement ${OFFER.durationDays} jours supplémentaires au même tarif.`;

/** Lowercase ISO 4217 code, as Beacons expects it. */
export const OFFER_CURRENCY_LOWER = OFFER.currency.toLowerCase();
