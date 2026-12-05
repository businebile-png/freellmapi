import Link from "next/link";
import { MarketingPage } from "@/components/marketing/site";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { OFFER, OFFER_EXPIRY_NOTICE, OFFER_HEADLINE, OFFER_PAYMENT_NOTICE, formatPrice } from "@/config/offer";
import { ACCESS_CONDITIONS, HOW_IT_WORKS } from "@/content/offer-copy";
import { activationDelayText, purchaseUrl } from "@/lib/env";

export const metadata = { title: "Tarif", description: `${OFFER_HEADLINE}. ${OFFER_PAYMENT_NOTICE}.` };

export default function PricingPage() {
  const buyUrl = purchaseUrl();
  return (
    <MarketingPage title="Un tarif, sans abonnement" intro={`${OFFER.name} : ${OFFER_HEADLINE}.`}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className="rounded-lg border border-rule bg-surface p-6" aria-labelledby="offre">
          <h2 id="offre" className="text-lg font-semibold text-text">
            {OFFER.name}
          </h2>
          <p className="tabular mt-3 text-5xl font-semibold text-text">{formatPrice(OFFER.priceCents)}</p>
          <p className="mt-1 text-muted">pour {OFFER.durationDays} jours d’accès</p>
          <p className="mt-4 font-medium text-text">{OFFER_PAYMENT_NOTICE}</p>
          <p className="mt-2 text-sm text-muted">{OFFER_EXPIRY_NOTICE}</p>
          <div className="mt-6 grid gap-2">
            {buyUrl ? (
              <a href={buyUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses("primary", "lg")}>
                Acheter {OFFER.durationDays} jours sur Beacons
              </a>
            ) : (
              <Notice title="Vente pas encore ouverte">
                La page d’achat n’est pas encore publiée. <Link href="/contact">Écrivez-nous</Link> pour être prévenu de l’ouverture.
              </Notice>
            )}
            <Link href="/inscription" className={buttonClasses("secondary", "lg")}>
              Créer d’abord un compte gratuit
            </Link>
          </div>
          <p className="mt-4 text-[13px] text-faint">Le paiement se fait sur Beacons. PRODUCT RADAR ne voit ni ne stocke vos données de carte.</p>
        </section>

        <div className="grid content-start gap-8">
          <section aria-labelledby="inclus">
            <h2 id="inclus" className="text-lg font-semibold text-text">
              Ce que comprend l’accès Premium
            </h2>
            <ul className="mt-3 grid list-disc gap-1.5 pl-5 text-muted">
              <li>Vos fiches produit privées, les données réelles et le catalogue partagé.</li>
              <li>Imports CSV, saisie de relevés et d’offres, connecteurs officiels.</li>
              <li>Score Radar détaillé, radar des tendances, comparateur jusqu’à cinq produits.</li>
              <li>Analyste, favoris, liste de suivi avec notes, alertes dans l’application.</li>
              <li>Exports PDF et CSV, historique de consultation.</li>
            </ul>
          </section>
          <section aria-labelledby="deroulement">
            <h2 id="deroulement" className="text-lg font-semibold text-text">
              Déroulement
            </h2>
            <ol className="mt-3 grid list-decimal gap-2 pl-5 text-muted">
              {HOW_IT_WORKS.map((s) => (
                <li key={s.title}>
                  <strong className="text-text">{s.title}.</strong> {s.description}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm text-muted">Délai d’activation annoncé : {activationDelayText()}.</p>
          </section>
          <section aria-labelledby="conditions">
            <h2 id="conditions" className="text-lg font-semibold text-text">
              Conditions d’accès
            </h2>
            <ul className="mt-3 grid list-disc gap-1.5 pl-5 text-muted">
              {ACCESS_CONDITIONS.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted">
              Voir les <Link href="/conditions" className="text-link underline">conditions générales de vente</Link> et la{" "}
              <Link href="/remboursement" className="text-link underline">politique de remboursement</Link>.
            </p>
          </section>
        </div>
      </div>
    </MarketingPage>
  );
}
