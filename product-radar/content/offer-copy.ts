/**
 * Commercial copy shared by the website (pricing, FAQ, landing page) and the
 * Beacons product page. Prices are never written here by hand: they come from
 * config/offer.ts so every surface shows the same amount.
 *
 * Rules applied to this copy:
 * - no promise of sales, income or "winning" products;
 * - every capability listed exists in the application;
 * - limits are stated where they apply (data sources, AI configuration).
 */
import {
  OFFER,
  OFFER_EXPIRY_NOTICE,
  OFFER_HEADLINE,
  OFFER_PAYMENT_NOTICE,
  OFFER_PRICE_LABEL,
} from "@/config/offer";

export const PRODUCT_TAGLINE = "Discover Opportunities Before Others";

export const PRODUCT_SUMMARY =
  "PRODUCT RADAR est un logiciel en ligne destiné aux personnes qui souhaitent analyser des produits, étudier les tendances du marché et observer la concurrence pour mieux orienter leurs recherches e-commerce.";

export const PRODUCT_DISCLAIMER =
  "PRODUCT RADAR est une aide à la décision. Il ne garantit ni qu’un produit se vendra, ni un chiffre d’affaires, ni un gain.";

export type Feature = { title: string; description: string };

export const FEATURES: Feature[] = [
  {
    title: "Radar de tendances",
    description:
      "Classe produits et catégories en émergence, en progression, stables ou en baisse, avec la période et la source de chaque mesure.",
  },
  {
    title: "Analyse de produits",
    description:
      "Une fiche par produit : prix observés, sources, historique des relevés, risques identifiés et date de dernière mise à jour.",
  },
  {
    title: "Analyse concurrentielle",
    description:
      "Enregistrez vos concurrents, leurs produits et leurs prix pour suivre leurs évolutions dans le temps.",
  },
  {
    title: "Comparateur de produits",
    description:
      "Jusqu’à cinq produits côte à côte : prix, tendance, concurrence, risques et niveau de confiance.",
  },
  {
    title: "Score d’opportunité avec explication",
    description:
      "Une note sur 100 détaillée critère par critère, avec les facteurs positifs et négatifs, les données utilisées et celles qui manquent.",
  },
  {
    title: "Liste de produits favoris",
    description: "Gardez de côté les produits que vous voulez étudier.",
  },
  {
    title: "Alertes et suivi",
    description:
      "Une liste de surveillance avec vos notes, et des alertes dans l’application quand un produit suivi change de prix ou de tendance.",
  },
  {
    title: "Assistant IA",
    description:
      "Des analyses qui séparent faits vérifiés, estimations, hypothèses et recommandations, sans inventer de chiffres ni de sources.",
  },
  {
    title: "Tableau de bord personnalisé",
    description:
      "Vos meilleurs scores, vos alertes récentes et vos dernières consultations sur un seul écran.",
  },
];

export type Step = { title: string; description: string };

export const HOW_IT_WORKS: Step[] = [
  {
    title: "Achat",
    description: `Vous réglez ${OFFER_PRICE_LABEL} en une seule fois. Aucun abonnement, aucun prélèvement automatique.`,
  },
  {
    title: "Création du compte",
    description:
      "Vous créez votre compte PRODUCT RADAR avec la même adresse e-mail que celle utilisée lors de l’achat.",
  },
  {
    title: "Vérification et activation",
    description: `Votre commande est vérifiée dans les registres de vente, puis vos ${OFFER.durationDays} jours d’accès Premium sont activés. L’accès n’est jamais activé sur la seule base d’une page de confirmation.`,
  },
  {
    title: "Fin de l’accès",
    description: `Au bout de ${OFFER.durationDays} jours, l’accès Premium s’arrête automatiquement. Vous gardez l’accès à votre compte et pouvez racheter ${OFFER.durationDays} jours si vous le souhaitez.`,
  },
];

export const ACCESS_CONDITIONS: string[] = [
  `Durée : ${OFFER.durationDays} jours consécutifs à compter de l’activation qui suit la vérification du paiement.`,
  OFFER_PAYMENT_NOTICE + ".",
  "Accès personnel à un compte, non cessible.",
  "À l’expiration, les fonctions Premium sont bloquées automatiquement ; vos informations de compte restent consultables.",
  "Un nouvel achat volontaire ajoute 30 jours ; s’il a lieu avant l’expiration, ces jours s’ajoutent à la suite de la période en cours.",
  "Les données affichées proviennent de sources identifiées, de vos imports et de vos saisies. Chaque donnée indique sa source et sa date.",
  "Navigateur récent et connexion Internet nécessaires.",
];

export type FaqItem = { question: string; answer: string };

export const FAQ: FaqItem[] = [
  {
    question: "Combien coûte PRODUCT RADAR ?",
    answer: `${OFFER_HEADLINE}. ${OFFER_PAYMENT_NOTICE}.`,
  },
  {
    question: "Est-ce un abonnement ?",
    answer:
      "Non. Vous payez une seule fois pour 30 jours d’accès. Rien n’est prélevé ensuite. Si vous voulez continuer, vous effectuez vous-même un nouvel achat.",
  },
  {
    question: "Que se passe-t-il au bout des 30 jours ?",
    answer: OFFER_EXPIRY_NOTICE,
  },
  {
    question: "Quand mon accès est-il activé ?",
    answer:
      "Après vérification de votre commande dans les registres de vente. Créez votre compte avec l’adresse e-mail utilisée lors de l’achat : l’activation se fait sur ce compte. Les 30 jours commencent à l’activation, pas à l’achat.",
  },
  {
    question: "PRODUCT RADAR me dit-il quels produits vont se vendre ?",
    answer:
      "Non. Le logiciel montre des tendances, des prix observés et un score expliqué pour vous aider à décider quoi étudier. Aucun outil ne peut garantir qu’un produit se vendra.",
  },
  {
    question: "D’où viennent les données ?",
    answer:
      "De sources publiques dont l’usage est autorisé, de vos imports CSV et de vos saisies. Chaque donnée indique sa source et sa date de collecte. Les données de démonstration sont signalées comme telles et ne sont jamais mélangées aux données réelles.",
  },
  {
    question: "Comment fonctionne le score sur 100 ?",
    answer:
      "Six critères : dynamique de tendance (25 points), demande observée (20), concurrence (20), potentiel de différenciation (15), stabilité des données (10) et risques commerciaux (10). Une donnée absente ne rapporte aucun point, et un score fondé sur trop peu de données est plafonné et signalé.",
  },
  {
    question: "L’assistant IA peut-il se tromper ?",
    answer:
      "Il ne travaille qu’à partir des données enregistrées dans PRODUCT RADAR et sépare faits, estimations, hypothèses et recommandations. Vérifiez toujours une recommandation avant d’engager un budget.",
  },
  {
    question: "Puis-je être remboursé ?",
    answer:
      "Oui, dans les conditions de la politique de remboursement, qui précise le délai de rétractation et le calcul applicable si l’accès a déjà été utilisé.",
  },
];
