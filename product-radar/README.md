# PRODUCT RADAR

**Discover Opportunities Before Others.**

PRODUCT RADAR est une application web d’aide à l’étude de produits pour le commerce en ligne. Elle réunit les données que vous collectez (saisie manuelle, import CSV, API autorisées), calcule un **Score Radar sur 100** dont chaque point est expliqué, classe les tendances et compare jusqu’à 5 produits. Elle ne promet jamais de ventes et n’invente aucune donnée.

> **État du projet :** application complète et testée localement, **pas encore ouverte aux clients**. Les actions qui restent à faire avant une bêta (hébergement, e-mails, identité légale, mise en vente sur Beacons) sont listées dans [`documentation/AUDIT_FINAL.md`](documentation/AUDIT_FINAL.md) et [`QUALITY_REPORT.md`](QUALITY_REPORT.md).

## Offre

**PRODUCT RADAR PREMIUM : 19,99 € pour 30 jours d’accès.**
Paiement unique — aucun renouvellement automatique.

- Les 30 jours commencent à l’activation, après vérification du paiement, et non au clic sur une page de confirmation.
- Un rachat pendant l’accès ajoute 30 jours à la suite de la période en cours.
- À la fin de la période, l’accès s’arrête seul. Aucun prélèvement n’a lieu.
- Le prix est défini à un seul endroit : [`config/offer.ts`](config/offer.ts). Chaque paiement garde le montant payé ; un changement de prix ne modifie jamais une transaction passée.

## Fonctionnalités

| Module | Rôle |
| --- | --- |
| Tableau de bord | Vue d’ensemble : meilleurs scores, tendances, alertes, données récentes |
| Découverte produits | Recherche, filtres, fiches détaillées, favoris, historique de consultation |
| Score Radar | Note sur 100 en 6 critères, pénalités affichées, recalcul à chaque nouvelle donnée ([règles](documentation/SCORING.md)) |
| Radar des tendances | Émergent, En progression, Stable, En baisse, Données insuffisantes |
| Concurrence | Offres concurrentes saisies, importées en CSV ou lues par API autorisée |
| Comparateur | Jusqu’à 5 produits, conclusion automatique, jamais de prévision de ventes |
| Analyste IA | Sépare faits, estimations, hypothèses et recommandations ; aucun chiffre non sourcé |
| Suivi | Liste de suivi avec notes, ordre et historique |
| Alertes | Centre d’alertes dans l’application, avec préférences |
| Exports | PDF et CSV (fiche, liste, comparaison, suivi) |
| Sources | Chaque donnée garde sa source : nom, adresse, type, conditions d’utilisation, fiabilité, dates |
| Administration | Utilisateurs, rôles, paiements, file de vérification, automatisations, journal d’audit, messages |
| Thèmes | Sombre ou clair, au choix avec le bouton de l’en-tête ; sans choix, le site suit la préférence de l’appareil |

Les **données de démonstration** sont signalées partout comme telles et ne se mélangent jamais aux données réelles. Un compte gratuit consulte la démonstration en lecture seule ; les données réelles et toutes les actions d’écriture demandent l’accès Premium.

## Démarrage rapide (développement)

Prérequis : Node.js 22, PostgreSQL 16.

```bash
npm ci
```

```bash
cp .env.example .env.local
```

Renseignez au minimum `DATABASE_URL`, `BETTER_AUTH_SECRET` (32 caractères ou plus) et `APP_URL` dans `.env.local`, puis :

```bash
npm run db:migrate
```

```bash
npm run db:seed-demo
```

```bash
ADMIN_EMAIL=vous@exemple.fr ADMIN_PASSWORD='un-mot-de-passe-long' npm run admin:create
```

```bash
npm run dev
```

L’application répond sur http://localhost:3000. Le guide complet est dans [`documentation/INSTALLATION.md`](documentation/INSTALLATION.md).

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build:standalone` | Build de production autonome (`.next/standalone`) avec ses fichiers statiques |
| `npm run start:standalone` | Lance le build autonome (`PORT`, `HOSTNAME`) |
| `npm run typecheck` | Vérification TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Tests Vitest (unitaires et intégration, base `TEST_DATABASE_URL`) |
| `npm run test:e2e` | Tests Playwright sur le build autonome (base `E2E_DATABASE_URL`) |
| `npm run db:migrate` | Applique les migrations |
| `npm run db:seed-demo` | Charge les données de démonstration |
| `npm run admin:create` | Crée le premier administrateur (ou `-- --promote e-mail`) |
| `npm run jobs:run -- <tâche>` | Lance une automatisation en ligne de commande |
| `npm run beacons:spec` | Régénère la fiche produit Beacons à partir de `config/offer.ts` |
| `npm run brand:render` | Régénère les visuels de marque |

## Architecture

```
app/            Pages (App Router) : site public, authentification, /app, /admin, API
components/     Composants d’interface (ui, app, admin, marketing, charts)
config/         Offre commerciale (source unique du prix)
content/        Textes commerciaux
database/       Schéma Drizzle, client PostgreSQL, migrations SQL
features/       Règles métier pures : score, tendances, comparaison, analyste, import CSV
services/       Accès aux données et cas d’usage (paiements, accès, connecteurs, exports…)
lib/            Environnement, authentification, sessions, e-mails, formats
scripts/        Migration, démonstration, administrateur, tâches, build autonome, tests
tests/          unit/, integration/ (Vitest) et e2e/ (Playwright)
documentation/  Guides, règles du score, dossier Beacons, audit
```

Technologies : Next.js 16 (App Router, `proxy.ts` avec CSP à nonce), React 19, TypeScript, Tailwind CSS 4, PostgreSQL et Drizzle ORM, Better Auth, Zod, pdf-lib, Vitest, Playwright.

## Sécurité, en bref

- Sessions côté serveur (cookie HttpOnly, SameSite=Lax, Secure en production), limites de tentatives de connexion.
- Contrôle des droits sur le serveur pour chaque page, action et export : rôles `user`, `support`, `admin`.
- Un accès Premium ne s’ouvre que pour un paiement enregistré et vérifié, au prix exact de l’offre. Une page de retour de paiement ne suffit jamais.
- En-têtes de sécurité : CSP à nonce, HSTS (appliqué par les navigateurs en HTTPS), X-Frame-Options, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy.
- Journal d’audit des actions sensibles. Aucun secret dans le dépôt : tout passe par les variables d’environnement ([`.env.example`](.env.example)).

## Documentation

- [Installation](documentation/INSTALLATION.md)
- [Déploiement](documentation/DEPLOIEMENT.md)
- [Administration et vérification des commandes](documentation/ADMINISTRATION.md)
- [Règles du Score Radar et des tendances](documentation/SCORING.md)
- [Rapport qualité](QUALITY_REPORT.md)
- [Audit final avant ouverture](documentation/AUDIT_FINAL.md)
- Dossier Beacons : [étude](documentation/beacons/ETUDE_BEACONS.md), [page de vente](documentation/beacons/PAGE_DE_VENTE.md), [parcours client](documentation/beacons/PARCOURS_CLIENT.md)
