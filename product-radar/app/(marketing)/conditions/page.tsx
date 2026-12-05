import Link from "next/link";
import { LegalDraftNotice } from "@/components/marketing/legal-draft";
import { MarketingPage, Prose, ToComplete } from "@/components/marketing/site";
import { OFFER, OFFER_PAYMENT_NOTICE, formatPrice } from "@/config/offer";
import { activationDelayText } from "@/lib/env";
import { legalInfo } from "@/lib/legal";

export const metadata = { title: "Conditions générales" };

export default function TermsPage() {
  const l = legalInfo();
  return (
    <MarketingPage title="Conditions générales d’utilisation et de vente">
      <LegalDraftNotice updated="5 décembre 2026" />
      <Prose>
        <h2>1. Objet</h2>
        <p>
          Les présentes conditions régissent l’utilisation du logiciel en ligne PRODUCT RADAR et l’achat de l’accès {OFFER.name}. PRODUCT RADAR est édité par{" "}
          <ToComplete value={l.publisherName} label="nom de l’éditeur" /> (voir les <Link href="/mentions-legales">mentions légales</Link>).
        </p>
        <h2>2. Compte</h2>
        <p>
          La création d’un compte est gratuite. Elle donne accès aux données de démonstration, signalées comme telles. Vous devez fournir une adresse e-mail valide et garder votre mot
          de passe confidentiel. Le compte est personnel.
        </p>
        <h2>3. Offre Premium</h2>
        <ul>
          <li>
            Prix : {formatPrice(OFFER.priceCents)} pour {OFFER.durationDays} jours d’accès. <ToComplete value={l.vatMention} label="mention de TVA applicable" />
          </li>
          <li>{OFFER_PAYMENT_NOTICE}.</li>
          <li>Les {OFFER.durationDays} jours commencent à l’activation de l’accès, qui suit la vérification du paiement, et non à la date d’achat.</li>
          <li>À la fin de la période, l’accès Premium s’arrête automatiquement. Aucun prélèvement n’a lieu ensuite.</li>
          <li>Un nouvel achat volontaire ajoute {OFFER.durationDays} jours ; s’il intervient avant la fin de la période en cours, ils s’ajoutent à sa suite.</li>
          <li>Le prix payé reste celui de la commande, même si le tarif change ensuite.</li>
        </ul>
        <h2>4. Commande et paiement</h2>
        <p>
          La commande et le paiement ont lieu sur la plateforme Beacons, selon ses propres conditions. Utilisez la même adresse e-mail pour l’achat et pour votre compte PRODUCT RADAR.
        </p>
        <h2>5. Activation</h2>
        <p>
          L’accès est activé après vérification de la commande dans le registre des ventes ({activationDelayText()}). Une page de confirmation de paiement ne suffit pas à ouvrir
          l’accès. Si l’adresse du compte n’est pas confirmée, l’activation attend sa confirmation. En cas de montant ou de devise ne correspondant pas à l’offre, la commande est
          examinée avant toute activation.
        </p>
        <h2>6. Droit de rétractation et remboursement</h2>
        <p>
          Vous disposez d’un délai de 14 jours pour vous rétracter. Les modalités et le calcul applicable lorsque l’accès a déjà été activé à votre demande sont décrits dans la{" "}
          <Link href="/remboursement">politique de remboursement</Link>.
        </p>
        <h2>7. Utilisation du service</h2>
        <ul>
          <li>Vous vous engagez à utiliser PRODUCT RADAR conformément à la loi et aux conditions d’utilisation des sources dont proviennent les données que vous importez.</li>
          <li>Il est interdit de tenter de contourner les contrôles d’accès, de surcharger le service ou de l’utiliser pour collecter des sites sans autorisation.</li>
          <li>Vous restez propriétaire des données que vous importez ou saisissez ; vous autorisez leur traitement pour vous fournir le service.</li>
        </ul>
        <h2>8. Nature du service et responsabilité</h2>
        <p>
          PRODUCT RADAR est une aide à la décision. Le score, les tendances et les analyses reposent sur les données disponibles et peuvent être incomplets. Ils ne garantissent ni
          qu’un produit se vendra, ni un chiffre d’affaires, ni un gain. Vous restez seul juge de vos décisions commerciales. L’éditeur s’efforce d’assurer la disponibilité du service
          mais ne peut garantir une disponibilité continue (maintenance, incident, panne d’un prestataire).
        </p>
        <h2>9. Suspension et fin du contrat</h2>
        <p>
          Vous pouvez supprimer votre compte à tout moment depuis la page Compte. L’éditeur peut suspendre un compte en cas de manquement grave aux présentes conditions (fraude,
          atteinte à la sécurité), après vous en avoir informé sauf urgence.
        </p>
        <h2>10. Médiation et droit applicable</h2>
        <p>
          En cas de litige, contactez d’abord le support. À défaut d’accord, vous pouvez recourir gratuitement au médiateur de la consommation :{" "}
          <ToComplete value={l.mediatorName} label="médiateur de la consommation" />
          {l.mediatorUrl ? (
            <>
              {" "}
              (<a href={l.mediatorUrl} target="_blank" rel="noopener noreferrer">
                {l.mediatorUrl}
              </a>
              )
            </>
          ) : null}
          . Les présentes conditions sont soumises au droit français.
        </p>
      </Prose>
    </MarketingPage>
  );
}
