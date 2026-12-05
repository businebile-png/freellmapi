/**
 * Builds the exact parameters for the Beacons connector tool
 * `update_store_product` (product creation), from the single offer config and
 * the shared copy. Nothing here talks to Beacons: the specification is applied
 * by a person, or by an agent session once the owner has validated it.
 *
 * Choices that keep the offer a one-time purchase:
 * - product_type "digital-products": a single checkout, no billing interval.
 *   (The "membership" type is the recurring one and is never used.)
 * - no `interval`, no payment plan, no strikethrough price, no review.
 * - `waitlist_enabled: true` in "coming_soon" mode: Beacons shows a waitlist
 *   instead of a checkout, so nobody can buy until the owner switches modes.
 */
import { BRAND } from "@/config/brand";
import {
  OFFER,
  OFFER_CURRENCY_LOWER,
  OFFER_EXPIRY_NOTICE,
  OFFER_HEADLINE,
  OFFER_PAYMENT_NOTICE,
} from "@/config/offer";
import {
  ACCESS_CONDITIONS,
  FAQ,
  FEATURES,
  HOW_IT_WORKS,
  PRODUCT_DISCLAIMER,
  PRODUCT_SUMMARY,
} from "@/content/offer-copy";

export type BeaconsSpecMode = "coming_soon" | "live";

export type BeaconsSpecInput = {
  mode: BeaconsSpecMode;
  /** Public URL of the deployed application, e.g. https://app.example.com */
  appUrl: string;
  /** Public URL of the refund policy page. */
  refundPolicyUrl: string;
  /** Public URL of the terms of sale page. */
  termsUrl: string;
  /** Hosted https images for the product gallery, in display order. */
  images: { url: string }[];
  /** Support address shown to buyers. */
  supportEmail: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function assertHttpsUrl(name: string, value: string): void {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} must be an absolute URL`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`${name} must use https`);
  }
}

/** Sanitised rich HTML for the Beacons "Description" section. */
export function buildCheckoutDescriptionHtml(input: BeaconsSpecInput): string {
  const p = (text: string) => `<p>${escapeHtml(text)}</p>`;
  const list = (items: string[]) =>
    `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;

  return [
    p(PRODUCT_SUMMARY),
    `<p><strong>${escapeHtml(OFFER_HEADLINE)}</strong><br>${escapeHtml(OFFER_PAYMENT_NOTICE)}</p>`,
    "<h3>Fonctionnalités</h3>",
    list(
      FEATURES.map(
        (f) => `<strong>${escapeHtml(f.title)}</strong> : ${escapeHtml(f.description)}`,
      ),
    ),
    "<h3>Comment ça marche</h3>",
    `<ol>${HOW_IT_WORKS.map(
      (s) => `<li><strong>${escapeHtml(s.title)}</strong> : ${escapeHtml(s.description)}</li>`,
    ).join("")}</ol>`,
    "<h3>Expiration de l’accès</h3>",
    p(OFFER_EXPIRY_NOTICE),
    "<h3>Conditions d’accès</h3>",
    list(ACCESS_CONDITIONS.map((c) => escapeHtml(c))),
    "<h3>Questions fréquentes</h3>",
    FAQ.map(
      (item) => `<p><strong>${escapeHtml(item.question)}</strong><br>${escapeHtml(item.answer)}</p>`,
    ).join(""),
    "<h3>Informations</h3>",
    p(PRODUCT_DISCLAIMER),
    `<p>Conditions de vente : <a href="${escapeHtml(input.termsUrl)}">${escapeHtml(input.termsUrl)}</a><br>Politique de remboursement : <a href="${escapeHtml(input.refundPolicyUrl)}">${escapeHtml(input.refundPolicyUrl)}</a><br>Contact : ${escapeHtml(input.supportEmail)}</p>`,
  ].join("");
}

export function buildPostPurchaseMessage(input: BeaconsSpecInput): string {
  return [
    "Merci pour votre achat.",
    `1. Créez votre compte sur ${input.appUrl}/inscription avec l’adresse e-mail utilisée pour cet achat.`,
    `2. Votre commande est vérifiée, puis vos ${OFFER.durationDays} jours d’accès Premium sont activés sur ce compte.`,
    `3. ${OFFER_PAYMENT_NOTICE}.`,
    `Une question : ${input.supportEmail}`,
  ].join("\n");
}

export function buildConfirmationEmail(input: BeaconsSpecInput): {
  subject: string;
  body: string;
} {
  return {
    subject: "Votre accès PRODUCT RADAR PREMIUM : prochaines étapes",
    body: [
      "Bonjour,",
      "",
      `Merci pour votre achat de ${OFFER.name} (${OFFER_HEADLINE}).`,
      "",
      "Pour activer votre accès :",
      `1. Créez votre compte sur ${input.appUrl}/inscription avec l’adresse e-mail utilisée pour cet achat.`,
      "2. Votre commande est vérifiée dans les registres de vente, puis votre accès Premium est activé sur ce compte.",
      `3. Les ${OFFER.durationDays} jours commencent à l’activation.`,
      "",
      OFFER_EXPIRY_NOTICE,
      "",
      `${OFFER_PAYMENT_NOTICE}.`,
      "",
      `Conditions de vente : ${input.termsUrl}`,
      `Politique de remboursement : ${input.refundPolicyUrl}`,
      `Contact : ${input.supportEmail}`,
    ].join("\n"),
  };
}

/** Parameters for `update_store_product` when creating the product. */
export function buildBeaconsCreateParams(input: BeaconsSpecInput) {
  assertHttpsUrl("appUrl", input.appUrl);
  assertHttpsUrl("termsUrl", input.termsUrl);
  assertHttpsUrl("refundPolicyUrl", input.refundPolicyUrl);
  input.images.forEach((image, index) => assertHttpsUrl(`images[${index}]`, image.url));

  const email = buildConfirmationEmail(input);
  const comingSoon = input.mode === "coming_soon";

  return {
    product_type: "digital-products" as const,
    title: OFFER.name,
    price_minor_units: OFFER.priceCents,
    currency: OFFER_CURRENCY_LOWER,
    include_strikethrough_price: false,
    // Buyer access to the delivered link inside Beacons, aligned with the offer.
    // Premium access in the application is enforced by the application itself.
    access_duration_days: OFFER.durationDays,
    cta_text: "Acheter 30 jours d’accès",
    custom_slug: "product-radar-premium",
    checkout_description: buildCheckoutDescriptionHtml(input),
    include_full_description: true,
    post_purchase_message: buildPostPurchaseMessage(input),
    confirmation_email_subject: email.subject,
    confirmation_email_body: email.body,
    meta_seo_title: `${OFFER.name} : ${OFFER_HEADLINE}`,
    meta_seo_description: `${PRODUCT_SUMMARY} ${OFFER_PAYMENT_NOTICE}.`,
    checkout_images: input.images.map((image) => ({
      file_path: image.url,
      image_url: image.url,
    })),
    availability: !comingSoon,
    waitlist_enabled: comingSoon,
    ...(comingSoon
      ? {
          waitlist_heading: "PRODUCT RADAR arrive bientôt",
          waitlist_description:
            "Laissez votre adresse e-mail pour être prévenu à l’ouverture. Aucun paiement n’est possible pour l’instant.",
          waitlist_button_text: "Me prévenir",
          waitlist_show_price: true,
        }
      : {}),
  };
}

/** Product page colours, applied in a second call once the product exists. */
export function buildBeaconsPageAppearance() {
  return {
    layout_type: "two-column",
    background_color: BRAND.colors.page,
    text_color: BRAND.colors.text,
    hyperlink_color: BRAND.colors.link,
    cta_background_color: BRAND.colors.accent,
    cta_text_color: BRAND.colors.accentInk,
    block_background_color: BRAND.colors.surface,
    block_text_color: BRAND.colors.text,
    font_family: "Mulish, sans-serif",
  };
}
