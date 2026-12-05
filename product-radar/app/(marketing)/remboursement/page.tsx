import Link from "next/link";
import { LegalDraftNotice } from "@/components/marketing/legal-draft";
import { MarketingPage, Prose } from "@/components/marketing/site";
import { OFFER, formatPrice } from "@/config/offer";

export const metadata = { title: "Politique de remboursement" };

export default function RefundPage() {
  const perDay = Math.round(OFFER.priceCents / OFFER.durationDays);
  return (
    <MarketingPage title="Politique de remboursement">
      <LegalDraftNotice updated="5 décembre 2026" />
      <Prose>
        <h2>Délai de rétractation</h2>
        <p>Vous pouvez vous rétracter dans les 14 jours qui suivent l’achat, sans avoir à vous justifier.</p>
        <h2>Montant remboursé</h2>
        <ul>
          <li>Accès pas encore activé : remboursement intégral de {formatPrice(OFFER.priceCents)}.</li>
          <li>
            Accès activé à votre demande avant la fin du délai de rétractation : remboursement du prix diminué de la part correspondant aux jours d’accès écoulés jusqu’à votre demande,
            soit {formatPrice(perDay)} environ par jour ({formatPrice(OFFER.priceCents)} divisé par {OFFER.durationDays} jours).
          </li>
        </ul>
        <h2>Comment demander un remboursement</h2>
        <p>
          Écrivez-nous depuis le <Link href="/contact">formulaire de contact</Link> en indiquant le numéro de commande Beacons et l’adresse e-mail utilisée lors de l’achat, avec une
          phrase claire, par exemple : « Je me rétracte de ma commande n° … passée le … ».
        </p>
        <h2>Délai et moyen de remboursement</h2>
        <p>
          Le remboursement est effectué dans les 14 jours suivant votre demande, par le même moyen de paiement, via Beacons. L’accès Premium lié à la commande remboursée est retiré.
        </p>
        <h2>Problème technique</h2>
        <p>
          Si un problème technique vous empêche d’utiliser le service, contactez le support : nous cherchons d’abord une solution, puis, à défaut, un remboursement proportionnel à la
          période inutilisable est étudié. Les garanties légales applicables aux services numériques s’appliquent en tout état de cause.
        </p>
        <h2>Après le délai de rétractation</h2>
        <p>
          Passé 14 jours, l’accès en cours n’est pas remboursé, sauf application d’une garantie légale. Aucun prélèvement n’ayant lieu après les {OFFER.durationDays} jours, il n’y a
          rien à résilier.
        </p>
      </Prose>
    </MarketingPage>
  );
}
