import Link from "next/link";
import { LegalDraftNotice } from "@/components/marketing/legal-draft";
import { MarketingPage, Prose, ToComplete } from "@/components/marketing/site";
import { legalInfo } from "@/lib/legal";

export const metadata = { title: "Politique de confidentialité" };

const ROWS = [
  ["Compte", "Nom, adresse e-mail, mot de passe chiffré (empreinte), rôle, date de création", "Fournir le service et sécuriser l’accès", "Exécution du contrat", "Jusqu’à la suppression du compte"],
  ["Sessions", "Adresse IP, navigateur, dates de connexion", "Sécurité des connexions, liste des sessions", "Intérêt légitime (sécurité)", "7 jours au plus"],
  ["Contenus", "Fiches produit, relevés, offres, sources, notes, commentaires, favoris, alertes, analyses", "Fournir les fonctions de l’outil", "Exécution du contrat", "Jusqu’à leur suppression ou celle du compte"],
  ["Historique de consultation", "Produits consultés et dates", "Afficher votre historique", "Exécution du contrat", "180 jours, effaçable à tout moment"],
  ["Commandes", "Numéro de commande, adresse e-mail d’achat, montant, devise, statut, dates", "Vérifier le paiement et ouvrir l’accès, comptabilité", "Exécution du contrat, obligation légale", "10 ans (obligations comptables)"],
  ["Messages de contact", "Nom, adresse e-mail, message", "Répondre à votre demande", "Consentement", "12 mois"],
  ["Journaux de sécurité", "Actions sensibles (connexion, paiement, rôle), identifiants techniques", "Sécurité et preuve", "Intérêt légitime", "12 mois"],
  ["Limitation des abus", "Clé technique liée à l’adresse IP ou au compte, compteur", "Empêcher les abus (connexion, imports, contact)", "Intérêt légitime", "2 jours"],
];

export default function PrivacyPage() {
  const l = legalInfo();
  return (
    <MarketingPage title="Politique de confidentialité" intro="Quelles données PRODUCT RADAR traite, pourquoi, pendant combien de temps, et comment exercer vos droits.">
      <LegalDraftNotice updated="5 décembre 2026" />
      <Prose>
        <h2>Responsable du traitement</h2>
        <p>
          <ToComplete value={l.publisherName} label="nom de l’éditeur" />, <ToComplete value={l.publisherAddress} label="adresse" />. Contact :{" "}
          <ToComplete value={l.contactEmail} label="adresse e-mail de contact" /> ou le <Link href="/contact">formulaire de contact</Link>.
        </p>
        <h2>Données traitées</h2>
      </Prose>
      <div className="mt-4 max-w-full overflow-x-auto rounded-md border border-rule" role="region" aria-label="Tableau des traitements" tabIndex={0}>
        <table className="w-full min-w-[48rem] text-left text-sm">
          <thead>
            <tr>
              {["Catégorie", "Données", "Finalité", "Base légale", "Durée de conservation"].map((h) => (
                <th key={h} scope="col" className="border-b border-rule px-3 py-2 font-medium text-muted">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r[0]}>
                {r.map((cell, i) => (
                  <td key={i} className={`border-b border-rule/60 px-3 py-2 align-top ${i === 0 ? "font-medium text-text" : "text-muted"}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-6">
        <Prose>
          <h2>Paiement</h2>
          <p>
            Le paiement a lieu sur Beacons et chez ses prestataires de paiement, qui traitent vos données de paiement sous leur propre responsabilité. PRODUCT RADAR ne reçoit ni ne
            stocke de numéro de carte : seuls le numéro de commande, l’adresse e-mail d’achat, le montant, la devise, le statut et la date sont enregistrés pour ouvrir l’accès.
          </p>
          <h2>Destinataires et sous-traitants</h2>
          <ul>
            <li>
              Hébergement de l’application et de la base de données : <ToComplete value={l.hostName} label="hébergeur" />.
            </li>
            <li>Envoi des e-mails de service (confirmation d’adresse, réinitialisation du mot de passe) : le prestataire d’envoi configuré par l’éditeur.</li>
            <li>
              Rédaction facultative des analyses par IA : si l’éditeur l’active et que vous cochez l’option, une fiche de données sur le produit (sans votre nom ni votre adresse) est
              envoyée à Anthropic (États-Unis), qui agit comme sous-traitant.
            </li>
            <li>Les appels aux API Wikipédia et eBay ne contiennent que le titre d’article ou la requête de recherche du produit, jamais de donnée personnelle.</li>
          </ul>
          <p>Aucune donnée n’est vendue ni utilisée à des fins publicitaires.</p>
          <h2>Transferts hors de l’Union européenne</h2>
          <p>
            Lorsqu’un prestataire est situé hors de l’Union européenne, le transfert est encadré par une décision d’adéquation ou par les clauses contractuelles types de la Commission
            européenne. La liste précise des prestataires est disponible sur demande.
          </p>
          <h2>Cookies</h2>
          <p>
            PRODUCT RADAR n’utilise qu’un cookie strictement nécessaire : le cookie de session qui vous garde connecté (7 jours au plus). Aucun cookie de mesure d’audience ni de
            publicité n’est déposé ; aucun bandeau de consentement n’est donc nécessaire.
          </p>
          <h2>Sécurité</h2>
          <p>
            Mots de passe chiffrés par empreinte, cookies sécurisés, connexion chiffrée, contrôle des droits sur le serveur pour chaque action, limitation des tentatives et journal des
            actions sensibles.
          </p>
          <h2>Vos droits</h2>
          <p>
            Vous disposez d’un droit d’accès, de rectification, d’effacement, de limitation, d’opposition et de portabilité. Depuis la page Compte, vous pouvez télécharger toutes vos
            données et supprimer votre compte. Pour toute autre demande, utilisez le <Link href="/contact">formulaire de contact</Link>. Vous pouvez aussi adresser une réclamation à
            la CNIL (<a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">cnil.fr</a>).
          </p>
        </Prose>
      </div>
    </MarketingPage>
  );
}
