/**
 * Writes the Beacons product specification files used for the human review
 * (step A of the Beacons mission). Everything comes from config/offer.ts and
 * content/offer-copy.ts, so the review files can never drift from the website.
 *
 *   npx tsx scripts/export-beacons-spec.ts [https://app.your-domain.com] [support@your-domain.com]
 *
 * Without arguments, placeholder addresses are used and must be replaced
 * before anything is submitted to Beacons. Nothing is sent to Beacons here.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { OFFER, OFFER_EXPIRY_NOTICE, OFFER_HEADLINE, OFFER_PAYMENT_NOTICE } from "../config/offer";
import { BEACONS_PLAN_FEES, estimateSale, PROCESSOR_FEES } from "../config/fees";
import { formatPrice } from "../config/offer";
import {
  ACCESS_CONDITIONS,
  FAQ,
  FEATURES,
  HOW_IT_WORKS,
  PRODUCT_DISCLAIMER,
  PRODUCT_SUMMARY,
  PRODUCT_TAGLINE,
} from "../content/offer-copy";
import {
  buildBeaconsCreateParams,
  buildBeaconsPageAppearance,
  buildCheckoutDescriptionHtml,
  type BeaconsSpecInput,
} from "../features/billing/beacons-product-spec";

const appUrl = (process.argv[2] ?? "https://votre-domaine.example").replace(/\/+$/, "");
const supportEmail = process.argv[3] ?? "support@votre-domaine.example";
const placeholders = !process.argv[2];

const input = (mode: BeaconsSpecInput["mode"]): BeaconsSpecInput => ({
  mode,
  appUrl,
  termsUrl: `${appUrl}/conditions`,
  refundPolicyUrl: `${appUrl}/remboursement`,
  supportEmail,
  images: ["cover.png", "features.png", "steps.png"].map((file) => ({
    url: `${appUrl}/brand/${file}`,
  })),
});

const outDir = resolve(__dirname, "..", "documentation", "beacons");
mkdirSync(outDir, { recursive: true });

const write = (file: string, content: string) => {
  writeFileSync(join(outDir, file), content.endsWith("\n") ? content : `${content}\n`, "utf8");
  console.log(`wrote documentation/beacons/${file}`);
};

const banner = placeholders
  ? "Adresses provisoires (votre-domaine.example) : à remplacer par l’adresse réelle de l’application avant toute soumission."
  : `Adresse de l’application : ${appUrl}`;

write("checkout-description.html", `<!-- Généré par scripts/export-beacons-spec.ts. ${banner} -->\n${buildCheckoutDescriptionHtml(input("live"))}`);

for (const mode of ["coming_soon", "live"] as const) {
  write(
    `beacons-product-spec.${mode === "live" ? "live" : "coming-soon"}.json`,
    JSON.stringify(
      {
        _note: `${banner} Paramètres de l’outil Beacons update_store_product (création). Non soumis : la soumission demande la validation explicite du propriétaire.`,
        create: buildBeaconsCreateParams(input(mode)),
        appearance_after_creation: buildBeaconsPageAppearance(),
      },
      null,
      2,
    ),
  );
}

const fee = (label: string, platform: keyof typeof BEACONS_PLAN_FEES, processor: keyof typeof PROCESSOR_FEES, card: string) => {
  const sale = estimateSale(OFFER.priceCents, BEACONS_PLAN_FEES[platform], PROCESSOR_FEES[processor]);
  return `| ${label} | ${card} | ${formatPrice(sale.grossCents)} | ${formatPrice(sale.platformFeeCents)} | ${formatPrice(sale.processorFeeCents)} | ${formatPrice(sale.netCents)} |`;
};
const rate = (key: keyof typeof PROCESSOR_FEES) =>
  `${(PROCESSOR_FEES[key].rate * 100).toLocaleString("fr-FR")} % + ${formatPrice(PROCESSOR_FEES[key].fixedCents)}`;
const checkedOn = new Date(`${PROCESSOR_FEES.stripe_eea_standard.checkedOn}T00:00:00Z`).toLocaleDateString("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const freeCommission = estimateSale(OFFER.priceCents, BEACONS_PLAN_FEES.free, PROCESSOR_FEES.stripe_eea_standard).platformFeeCents;

write(
  "PAGE_DE_VENTE.md",
  `# Page de vente Beacons : ${OFFER.name}

> Fichier généré par \`scripts/export-beacons-spec.ts\` depuis \`config/offer.ts\` et \`content/offer-copy.ts\`. Ne pas modifier à la main : modifier la source puis relancer le script.
>
> ${banner}

## En-tête

- Nom du produit : **${OFFER.name}**
- Accroche : ${PRODUCT_TAGLINE}
- Prix affiché : **${OFFER_HEADLINE}**
- Mention visible : **${OFFER_PAYMENT_NOTICE}**
- Type Beacons : produit numérique (\`digital-products\`), paiement unique. Le type « membership » (abonnement récurrent) n’est pas utilisé.
- Prix barré : aucun. Réduction : aucune.
- Bouton : « Acheter 30 jours d’accès »

## Description

${PRODUCT_SUMMARY}

## Fonctionnalités incluses

${FEATURES.map((f) => `- **${f.title}** : ${f.description}`).join("\n")}

## Comment ça marche

${HOW_IT_WORKS.map((s, i) => `${i + 1}. **${s.title}** : ${s.description}`).join("\n")}

## Expiration de l’accès

${OFFER_EXPIRY_NOTICE}

## Conditions d’accès

${ACCESS_CONDITIONS.map((c) => `- ${c}`).join("\n")}

## Questions fréquentes

${FAQ.map((q) => `**${q.question}**\n\n${q.answer}`).join("\n\n")}

## Informations légales

${PRODUCT_DISCLAIMER}

- Conditions de vente : ${appUrl}/conditions
- Politique de remboursement : ${appUrl}/remboursement
- Mentions légales : ${appUrl}/mentions-legales
- Confidentialité : ${appUrl}/confidentialite
- Contact : ${supportEmail}

## Visuels

| Fichier | Usage | Taille |
| --- | --- | --- |
| \`public/brand/cover.png\` | Image principale de la fiche | 2160 × 2160 |
| \`public/brand/features.png\` | Galerie : contenu de l’accès | 2160 × 2160 |
| \`public/brand/steps.png\` | Galerie : fonctionnement et expiration | 2160 × 2160 |
| \`public/brand/og-1200x630.png\` | Aperçu de lien (réseaux sociaux) | 1200 × 630 |
| \`public/brand/logo-mark.svg\` | Logo | vectoriel |

Captures d’écran réelles de l’application, prises sur le build de production avec les données de démonstration : \`documentation/beacons/captures/\` (contenu et usage dans \`LISEZMOI.md\`). Aucune maquette ne remplace une capture réelle ; à refaire depuis l’application déployée si l’interface change.

## Estimation des frais pour une vente

Chiffres relus sur les pages officielles le ${checkedOn} (voir \`config/fees.ts\`) : commission Beacons selon l’offre (article « Beacons Pricing Plans », modifié le 17 novembre 2026) et tarifs Stripe France. À confirmer pour votre compte : votre offre Beacons et les frais de paiement réellement appliqués à vos ventes.

| Offre Beacons | Carte de l’acheteur | Prix payé | Commission Beacons | Frais de paiement | Net estimé |
| --- | --- | --- | --- | --- | --- |
${fee("Gratuite (9 %)", "free", "stripe_eea_standard", "standard EEE")}
${fee("Gratuite (9 %)", "free", "stripe_eea_premium", "premium EEE")}
${fee("Creator Plus (0 %)", "creator_plus", "stripe_eea_standard", "standard EEE")}
${fee("Creator Plus (0 %)", "creator_plus", "stripe_eea_premium", "premium EEE")}

Frais Stripe : carte standard de l’EEE ${rate("stripe_eea_standard")}, carte premium de l’EEE ${rate("stripe_eea_premium")}, carte internationale ${rate("stripe_international")} (plus 2 % en cas de conversion de devises).

L’offre Creator Plus coûte 30 $ par mois ou 300 $ par an (tarif officiel, en dollars) : elle supprime la commission de 9 %, soit ${formatPrice(freeCommission)} par vente. C’est une dépense récurrente : sa souscription demande votre accord.
`,
);
