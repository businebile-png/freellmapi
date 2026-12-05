/**
 * Interface strings shared across screens (navigation, statuses, common
 * actions). French is the reference language; another language is added by
 * providing a dictionary with the same keys and passing its locale to the
 * formatting helpers in lib/format.ts.
 */
export const LOCALES = ["fr"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_APP_LOCALE: Locale = "fr";

const fr = {
  nav: {
    dashboard: "Tableau de bord",
    products: "Produits",
    trends: "Tendances",
    competitors: "Concurrence",
    compare: "Comparateur",
    analyst: "Analyste IA",
    favorites: "Favoris",
    watchlist: "Suivi",
    alerts: "Alertes",
    exports: "Exports",
    sources: "Sources et imports",
    history: "Historique",
    subscription: "Abonnement",
    account: "Compte",
    admin: "Administration",
    signOut: "Se déconnecter",
    menu: "Menu",
    main: "Navigation principale",
  },
  theme: {
    toLight: "Passer au thème clair",
    toDark: "Passer au thème sombre",
  },
  admin: {
    overview: "Vue d’ensemble",
    users: "Utilisateurs",
    payments: "Paiements",
    sources: "Sources et connecteurs",
    jobs: "Automatisations",
    audit: "Journal d’audit",
    messages: "Messages",
    backToApp: "Retour à l’application",
  },
  common: {
    demoData: "Données de démonstration",
    realData: "Données réelles",
    save: "Enregistrer",
    cancel: "Annuler",
    delete: "Supprimer",
    loading: "Chargement…",
  },
} as const;

type Dictionary = typeof fr;

const dictionaries: Record<Locale, Dictionary> = { fr };

export function t(locale: Locale = DEFAULT_APP_LOCALE): Dictionary {
  return dictionaries[locale];
}
