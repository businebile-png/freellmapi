# Captures d’écran de PRODUCT RADAR

Captures réelles de l’application (build de production), prises le 5 décembre 2026 à une densité de pixels 2 (iPhone 13 pour la capture mobile).

**Toutes les données visibles sont des données de démonstration**, signalées comme telles dans l’interface (badge « Démo » et encadré « Données de démonstration »). Les comptes utilisés s’appellent « Démo » et ont des adresses du domaine réservé `product-radar.test` : aucune capture ne présente un vrai client ni un vrai marché. Ne recadrez pas une capture de façon à masquer la mention de démonstration.

| Fichier | Contenu | Usage suggéré |
| --- | --- | --- |
| `01-accueil.png` | Page d’accueil publique | Visuel principal, présentation |
| `02-tableau-de-bord-demonstration.png` | Tableau de bord d’un compte gratuit : démonstration, offre 19,99 € pour 30 jours, paiement unique | Parcours client, offre |
| `03-decouverte-produits.png` | Découverte produits avec filtres et scores | Fonctionnalités |
| `04-fiche-produit.png` | Fiche produit : Score Radar détaillé, tendance justifiée | Visuel « score expliqué » |
| `04b-fiche-produit-complete.png` | Fiche produit complète (page entière) | Documentation |
| `05-radar-tendances.png` | Radar des tendances | Fonctionnalités |
| `06-comparateur.png` | Comparateur et conclusion automatique, sans prévision de ventes | Fonctionnalités |
| `07-analyste.png` | Analyste : faits sourcés et estimations avec leur méthode | Visuel « analyste » |
| `07b-analyste-complet.png` | Analyse complète (faits, estimations, hypothèses, recommandations) | Documentation |
| `08-abonnement-actif.png` | Page Abonnement d’un accès actif : date de fin, aucun renouvellement automatique | Rassurer sur le paiement unique |
| `09-mobile-fiche-produit.png` | Fiche produit sur téléphone | Affichage mobile |

Les mêmes captures en thème clair sont dans `theme-clair/`. Le thème sombre reste celui de la fiche de vente.

## Régénérer

Après un changement d’interface, régénérez-les à partir du build de production (base e2e recréée, voir [Installation](../../INSTALLATION.md)) :

```bash
npm run build
```

```bash
npm run tools:captures
```

Thème clair :

```bash
CAPTURE_THEME=light npm run tools:captures
```
