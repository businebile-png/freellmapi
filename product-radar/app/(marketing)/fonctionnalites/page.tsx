import Link from "next/link";
import { MarketingPage } from "@/components/marketing/site";
import { buttonClasses } from "@/components/ui/button";
import { FEATURES } from "@/content/offer-copy";

export const metadata = { title: "Fonctionnalités", description: "Radar de tendances, fiches produit, score expliqué, comparateur, veille concurrentielle, analyste, suivi, alertes et exports." };

const SOURCES = [
  { title: "Vos fichiers CSV", text: "Produits, relevés d’indicateurs et offres concurrentes. Chaque ligne invalide est rejetée avec son motif ; des modèles sont fournis." },
  { title: "Vos saisies", text: "Relevés de prix, de demande ou d’avis et offres concurrentes, saisis depuis la fiche produit avec leur source et leur date." },
  { title: "Wikipédia (API officielle)", text: "Consultations quotidiennes de l’article lié au produit, en moyennes hebdomadaires, comme mesure d’intérêt public." },
  { title: "eBay Browse (API sous licence)", text: "Nombre d’annonces et prix médian pour une requête, si l’administrateur a configuré des clés eBay. Agrégats uniquement." },
];

export default function FeaturesPage() {
  return (
    <MarketingPage title="Fonctionnalités" intro="Un outil d’étude : il rassemble des données datées et sourcées, les note de façon transparente et vous laisse décider.">
      <ul className="grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <li key={f.title} className="border-t border-rule pt-4">
            <h2 className="font-semibold text-text">{f.title}</h2>
            <p className="mt-1.5 text-sm text-muted">{f.description}</p>
          </li>
        ))}
      </ul>

      <section aria-labelledby="sources" className="mt-14">
        <h2 id="sources" className="text-2xl font-semibold text-text">D’où viennent les données</h2>
        <p className="mt-2 max-w-2xl text-muted">
          PRODUCT RADAR n’aspire aucun site. Les données viennent de vos fichiers, de vos saisies et d’API dont les conditions autorisent l’usage. Chaque donnée garde sa source, sa date de
          collecte et un niveau de fiabilité.
        </p>
        <ul className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {SOURCES.map((s) => (
            <li key={s.title} className="border-t border-rule pt-4">
              <h3 className="font-semibold text-text">{s.title}</h3>
              <p className="mt-1.5 text-sm text-muted">{s.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="limites" className="mt-14 max-w-3xl">
        <h2 id="limites" className="text-2xl font-semibold text-text">Ce que l’outil ne fait pas</h2>
        <ul className="mt-4 grid list-disc gap-2 pl-5 text-muted">
          <li>Il ne prédit pas les ventes, le chiffre d’affaires ou la marge d’un produit.</li>
          <li>Il ne remplace pas un test réel : le score indique où concentrer vos recherches.</li>
          <li>Il n’envoie pas d’alertes par e-mail ou sur mobile : les alertes produit restent dans l’application.</li>
          <li>Les données de démonstration servent à découvrir l’outil ; elles ne décrivent aucun marché réel et ne sont jamais mélangées aux vôtres.</li>
          <li>La rédaction des analyses par IA n’est disponible que si l’administrateur l’a configurée ; l’analyse calculée par règles fixes est toujours disponible.</li>
        </ul>
      </section>

      <div className="mt-12 flex flex-wrap gap-3">
        <Link href="/inscription" className={buttonClasses("primary", "lg")}>
          Créer un compte gratuit
        </Link>
        <Link href="/tarifs" className={buttonClasses("secondary", "lg")}>
          Voir le tarif
        </Link>
      </div>
    </MarketingPage>
  );
}
