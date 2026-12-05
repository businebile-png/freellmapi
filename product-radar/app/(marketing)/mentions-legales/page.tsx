import Link from "next/link";
import { LegalDraftNotice } from "@/components/marketing/legal-draft";
import { MarketingPage, Prose, ToComplete } from "@/components/marketing/site";
import { legalInfo } from "@/lib/legal";

export const metadata = { title: "Mentions légales" };

export default function LegalNoticePage() {
  const l = legalInfo();
  return (
    <MarketingPage title="Mentions légales">
      <LegalDraftNotice updated="5 décembre 2026" />
      <Prose>
        <h2>Éditeur du site</h2>
        <p>
          Le site et le service PRODUCT RADAR sont édités par <ToComplete value={l.publisherName} label="nom ou dénomination sociale" />,{" "}
          <ToComplete value={l.publisherStatus} label="statut juridique (par exemple entrepreneur individuel)" />, dont l’adresse est{" "}
          <ToComplete value={l.publisherAddress} label="adresse postale" />.
        </p>
        <p>
          Numéro SIRET : <ToComplete value={l.siret} label="SIRET" />. TVA : <ToComplete value={l.vatMention} label="numéro de TVA ou mention de franchise" />.
        </p>
        <p>
          Directeur de la publication : <ToComplete value={l.director ?? l.publisherName} label="directeur de la publication" />. Contact :{" "}
          <ToComplete value={l.contactEmail} label="adresse e-mail de contact" /> ou le <Link href="/contact">formulaire de contact</Link>.
        </p>
        <h2>Hébergement</h2>
        <p>
          Le site est hébergé par <ToComplete value={l.hostName} label="nom de l’hébergeur" />, <ToComplete value={l.hostAddress} label="adresse de l’hébergeur" />.
        </p>
        <h2>Propriété intellectuelle</h2>
        <p>
          Le logiciel, les textes, la marque PRODUCT RADAR et les éléments graphiques du site sont protégés. Toute reproduction sans autorisation est interdite. Les données que vous
          importez ou saisissez restent les vôtres.
        </p>
        <h2>Données personnelles</h2>
        <p>
          Le traitement des données personnelles est décrit dans la <Link href="/confidentialite">politique de confidentialité</Link>.
        </p>
      </Prose>
    </MarketingPage>
  );
}
