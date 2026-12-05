# Rapport qualité : PRODUCT RADAR

Date : 5 décembre 2026. Branche `claude/admiring-einstein-oynfqn`.
Chaque résultat ci-dessous vient d’une commande réellement exécutée sur le code de cette branche ; la commande est indiquée pour pouvoir la relancer. Aucun résultat n’est estimé.

## Synthèse

| Vérification | Commande | Résultat |
| --- | --- | --- |
| Types | `npx tsc --noEmit` | 0 erreur |
| Lint | `npx eslint .` | 0 erreur, 0 avertissement |
| Tests unitaires et d’intégration | `npm test` (PostgreSQL de test) | **78 / 78** réussis, 10 fichiers |
| Tests de bout en bout | `npm run test:e2e` sur le **build de production autonome** | **54 / 54** réussis, 11 fichiers |
| Build de production | `npm run build` | réussi : 53 entrées (39 pages, 9 routes d’API, robots, sitemap, icône, 2 pages d’erreur) |
| Accessibilité | axe-core, règles WCAG 2.2 A et AA, 36 pages dans chacun des deux thèmes (sombre et clair) | 0 violation (2 corrigées pendant l’audit) |
| Affichage mobile | 36 pages, 2 téléphones (390 et 320 px) et une tablette (768 px) | 0 px hors écran (13 pages corrigées pendant l’audit, en-tête public corrigé sur tablette) |
| Liens internes | parcours automatique, 108 adresses (12 publiques, 69 dans l’application, 27 dans l’administration) | 0 lien mort, 0 lien factice (1 lien mort corrigé pendant l’audit) |
| Dépendances | `npm audit` | 4 alertes modérées, outillage de développement uniquement (détail plus bas) |
| Performances | `npm run tools:perf` | détail plus bas, fichier [`documentation/mesures/performance.json`](documentation/mesures/performance.json) |
| Base de données injoignable | serveur lancé sans base accessible | refus par défaut, aucune fuite d’information (détail plus bas) |

Environnement de mesure : conteneur Linux, 4 processeurs virtuels Intel Xeon 2,30 GHz, 15,7 Go de mémoire, Node.js 22.23.5, PostgreSQL 16 local, Chromium (Playwright 1.63).

## Ce que couvrent les tests

### Vitest (78 tests)

- **Offre et accès** : prix unique 19,99 EUR pour 30 jours sans renouvellement, formatage français, refus des montants non entiers ; estimation des frais par vente (offres Beacons, cartes standard et premium de l’EEE), chaque frais daté par rapport à sa page officielle ; calcul des droits (aucun accès sans achat, en attente, actif avec jours restants, expiration exacte sans renouvellement, annulation après remboursement, suspension prioritaire, rachat enchaîné sans perte de jour).
- **Paiements** (base réelle) : activation de 30 jours pour un acheteur vérifié au bon prix, figement des conditions de l’offre sur le paiement, rachat empilé, refus si montant ou devise diffèrent, paiement en attente ou échoué sans effet, doublon ignoré, attente de la confirmation de l’adresse puis activation automatique, confirmation d’identité par un administrateur avec note, commande sans compte conservée, retrait après remboursement, suspension et rétablissement, expiration après 30 jours, import Beacons idempotent.
- **Données** : fiches privées réellement privées, score recalculé à chaque donnée, refus de mélanger démonstration et réel, import CSV ligne par ligne avec rejets expliqués, alertes de score, liste de suivi (ordre, commentaires, historique), analyse sans IA séparant faits, estimations, hypothèses et recommandations.
- **Score et tendances** : seuils de 8 relevés et 28 jours, hausse, baisse, stabilité, émergence depuis une base faible, points invalides et doublons, critères bornés, plafond à 50, déterminisme, pénalités de risque, offres de plus de 180 jours ignorées.
- **Analyste IA** : aucun chiffre absent du dossier accepté, rejet des phrases générées citant un chiffre inconnu, repli sur l’analyse déterministe.
- **Plateforme** : nouvelles tentatives des automatisations et lien entre tentatives, échec final enregistré, purge du cache, limitation de débit, nouvelles tentatives HTTP temporaires seulement, connecteur Wikipédia (moyennes, article manquant), échecs de connecteur enregistrés sur la source, export PDF et CSV protégé contre les formules.
- **Fiche Beacons** : produit numérique à paiement unique (jamais un abonnement), mentions de prix, de durée et d’absence de renouvellement, mode « bientôt disponible », liens https uniquement, contrastes.

### Playwright (54 tests, build autonome, base dédiée recréée à chaque exécution)

| Fichier | Tests | Contenu |
| --- | --- | --- |
| `public.spec.ts` | 7 | prix identique partout sans prix barré, aucun bouton d’achat tant que Beacons n’est pas configuré, pages légales en brouillon, robots et sitemap, en-têtes de sécurité, formulaire de contact, page 404 |
| `auth.spec.ts` | 8 | redirection sans session, inscription et confirmation d’adresse, adresse déjà utilisée, réinitialisation du mot de passe, réponse neutre pour une adresse inconnue, redirection externe impossible, administration refusée aux clients, démonstration en lecture seule sans Premium |
| `premium.spec.ts` | 11 | parcours complet sur 30 jours (détail dans l’audit) |
| `billing-edge.spec.ts` | 7 | mauvais montant ou devise, commande en double, achat avant création du compte, adresse non confirmée, API d’import protégée, automatisations protégées, support en lecture seule |
| `account.spec.ts` | 2 | export des données personnelles, suppression du compte (et journal sans lien vers le compte supprimé) |
| `security.spec.ts` | 4 | fiche privée d’un autre client invisible (page, modification, PDF, CSV, comparaison), exports refusés sans session, cookie de session HttpOnly SameSite=Lax Secure, modification de compte refusée depuis un autre site (avec contre-épreuve depuis le site) |
| `accessibility.spec.ts` | 6 | axe-core sur 13 pages publiques, 16 pages Premium, 7 pages d’administration, en thème sombre puis en thème clair |
| `responsive.spec.ts` | 3 | aucun contenu hors écran sur 36 pages à 390 et 320 px et sur tablette (768 px), menu mobile |
| `theme.spec.ts` | 3 | préférence du système suivie sans choix enregistré, bouton du site public, choix gardé par le serveur (pas de flash), bouton dans l’application et dans le menu mobile |
| `links.spec.ts` | 3 | parcours de tous les liens internes, session intacte après le parcours |

Un test unitaire (`tests/unit/theme.test.ts`) vérifie aussi que chaque couleur du thème sombre existe dans le thème clair, que les deux blocs du thème clair sont identiques, qu’aucune couleur n’est un blanc ou un noir pur, et les contrastes du thème clair (4,5:1 pour le texte, 3:1 pour le contour des champs, dans les deux thèmes).

Outils lancés à la demande (hors suite de tests) : `npm run tools:perf` (mesures) et `npm run tools:captures` (captures d’écran avec données de démonstration).

## Performances mesurées

Build autonome en production, base locale, sans limitation réseau ni processeur : ces chiffres montrent le coût côté serveur et le poids des pages, pas l’expérience sur un réseau mobile réel.

| Page | Premier octet | Plus grand élément affiché (LCP) | Poids transféré |
| --- | --- | --- | --- |
| `/` | 17 ms | 120 ms | 217 Ko |
| `/tarifs` | 14 ms | 116 ms | 215 Ko |
| `/fonctionnalites` | 13 ms | 152 ms | 215 Ko |
| `/faq` | 9 ms | 116 ms | 218 Ko |
| `/connexion` | 12 ms | 76 ms | 217 Ko |
| `/app` | 25 ms | 112 ms | 235 Ko |
| `/app/produits` | 28 ms | 172 ms | 238 Ko |
| Fiche produit | 46 ms | 160 ms | 248 Ko |
| `/app/tendances` | 22 ms | 100 ms | 243 Ko |
| Comparateur (3 produits) | 30 ms | 116 ms | 246 Ko |
| Analyste | 21 ms | 108 ms | 238 Ko |
| `/app/abonnement` | 44 ms | 164 ms | 238 Ko |

JavaScript transféré : 147 à 150 Ko par page (compressé).

Charge (requêtes simultanées depuis la même machine, session Premium) :

| Adresse | Requêtes | Simultanées | Médiane | 95e centile | Erreurs | Débit |
| --- | --- | --- | --- | --- | --- | --- |
| `/` | 200 | 10 | 91 ms | 127 ms | 0 | 101 req/s |
| `/app/produits` | 200 | 10 | 146 ms | 228 ms | 0 | 64 req/s |
| Fiche produit | 200 | 10 | 264 ms | 344 ms | 0 | 36 req/s |
| Export CSV | 50 | 5 | 29 ms | 83 ms | 0 | 146 req/s |

La fiche produit est la page la plus coûteuse (score, séries, offres, sources, historique). Ce n’est pas un test de capacité : il donne un ordre de grandeur pour une bêta.

## Dépendances (`npm audit`)

4 alertes de gravité modérée, une seule cause : `esbuild` 0.18 (avis GHSA-67mh-4wv8-2f99, qui concerne le serveur de développement d’esbuild), installé par `drizzle-kit` (outil de génération des migrations) via `@esbuild-kit`.

- `drizzle-kit` est une dépendance de développement. npm la compte aussi en production parce que `better-auth` la déclare comme dépendance « pair » facultative.
- Le serveur de développement d’esbuild n’est jamais lancé par le projet.
- Vérifié : ni `esbuild` ni `drizzle-kit` ne figurent dans le build de production (`.next/standalone/node_modules`).
- Le correctif automatique proposé (`npm audit fix --force`) rétrograderait `drizzle-kit` vers une ancienne version incompatible : non appliqué. À reprendre quand `drizzle-kit` ne dépendra plus de `@esbuild-kit`.

Aucune alerte haute ou critique.

À l’installation (`npm ci`), npm signale aussi qu’ESLint 9 n’est plus maintenu : le projet utilise la 9.39.5, dernière version de la branche 9, alors que la version actuelle est la 10.16.0. C’est un outil de développement, absent du build de production. Montée de version à prévoir après avoir vérifié que `eslint-config-next` la prend en charge.

## Sources externes vérifiées en réel (5 décembre 2026)

Après autorisation de ces hôtes dans l’environnement de développement :

- **Wikimedia, par le connecteur de l’application** (`collectWikipediaPageviews`, cache PostgreSQL compris), article `fr:Trottinette électrique` : réponse HTTP 200 en 444 ms, 18 moyennes hebdomadaires du 7 août au 4 décembre 2026 (dernière valeur : 30,3 consultations par jour). Le second appel est servi par le cache en 2 ms, avec un résultat identique. Un article absent reçoit une vraie réponse 404, traduite en « Article introuvable sur Wikipédia ou sans consultations. ».
- Lors d’un premier essai de trois appels rapprochés, le premier a pris 20,6 s et le troisième a fini en erreur « Réponse HTTP 429 » (trop de requêtes) après les nouvelles tentatives prévues ; l’essai suivant, 30 s plus tard, a répondu normalement. L’essai envoyait un nom de client générique sans contact : en production, Wikimedia demande un User-Agent avec un contact réel (`CONNECTOR_CONTACT_URL`, ou à défaut `APP_URL/contact`).
- **Proxy sortant** : le `fetch` de Node ignore `HTTPS_PROXY` par défaut ; le premier appel a donc échoué avec « Service injoignable » dans cet environnement à proxy obligatoire. Avec `NODE_USE_ENV_PROXY=1` (Node 22.23), il passe. Noté dans le guide de déploiement.
- **Frais** : commission Beacons (article officiel « Beacons Pricing Plans », modifié le 17 novembre 2026 : 9 % avec les offres Free et Creator, 0 % avec Creator Plus à 30 $ par mois) et tarifs Stripe France (1,5 % + 0,25 € carte standard de l’EEE, 3,15 % + 0,25 € carte internationale) conformes à `config/fees.ts`. Ajouté : carte premium de l’EEE, 2,8 % + 0,25 €. Reste à confirmer par le propriétaire pour son compte.
- **Webhook Beacons** : la demande publique de déclencheur après achat (Zapier, webhooks par produit) est toujours au statut « open » (41 votes, 21 commentaires). L’activation reste donc manuelle ou assistée.

## Contrôle de conception Hallmark (5 décembre 2026)

Le vérificateur de Hallmark (`sloplint.mjs --render`, navigateur réel, largeurs de 375 à 1920 px) a été lancé sur l’accueil, le tarif et la connexion :

- **Corrigé** : à 768 px, l’en-tête public dépassait de l’écran de 42 px (le menu complet s’affichait trop tôt) et « Questions fréquentes » passait sur deux lignes. Le menu complet s’affiche désormais à partir de 1024 px. Le test d’affichage couvre maintenant une tablette, et il échoue sur l’ancienne version.
- **Corrigé** : le contour des champs de formulaire n’atteignait pas 3:1 de contraste (règle « Floor » de Hallmark) ; nouvelle couleur dédiée dans les deux thèmes.
- **Fausse alerte, conservée** : « texte sous un autre élément » pour le lien d’évitement « Aller au contenu ». Ce lien est masqué volontairement et n’apparaît, au-dessus de tout, qu’à la navigation au clavier (WCAG 2.4.1).
- **Non bloquant, conservé** : un lien dans une phrase qui passe à la ligne à 1024 px, et quatre graisses de police au lieu de trois.

## Base de données injoignable

Serveur de production lancé avec une base inaccessible :

- les pages publiques répondent normalement (200) ;
- une page privée avec un cookie de session redirige vers la connexion : sans base, la session ne peut pas être vérifiée, l’accès est donc refusé ;
- l’API de connexion et les automatisations répondent 500 avec un corps vide : aucune trace technique, aucune adresse de base, aucun secret dans les réponses ;
- l’erreur détaillée apparaît seulement dans le journal du serveur.

## Historique des corrections

Défauts trouvés par les vérifications, corrigés, puis vérifiés à nouveau.

| Commit | Défaut | Trouvé par | Correction | Vérification |
| --- | --- | --- | --- | --- |
| `7f05f59` | Point final manquant dans l’avis Premium | tests de bout en bout | texte corrigé | test vert |
| `7f05f59` | Identifiants HTML en double dans la page Paiements (étiquettes associées au mauvais champ) | tests de bout en bout | identifiants préfixés par tableau | test vert |
| `ded9c04` | Note interne de vérification d’un paiement visible par le client dans sa page Abonnement | revue du code | la note n’est plus lue pour la vue client | tests verts |
| `7f05f59` | Build autonome imbriqué dans un sous-dossier (fichier de verrouillage du dépôt parent) | lancement du build autonome | racine de traçage fixée | serveur autonome lancé par les tests |
| `04f3893` | La fiche privée d’un autre client répondait 200 (écran « introuvable », sans donnée privée) au lieu de 404 | nouveau test de sécurité | suppression de `app/app/loading.tsx`, écran 404 dans l’application, indicateur de chargement sur les liens du menu | test de sécurité vert |
| `892776d` | Description de la tâche de nettoyage incomplète (ne disait pas que le journal et les messages de plus de 12 mois sont supprimés) | rédaction de la documentation | description corrigée | relecture du code |
| `dd26986` | **13 pages sur 35 coupées sur téléphone** (fiche produit, comparateur, abonnement, compte, administration…), masqué par `overflow-x: clip` sur `body` | revue des captures d’écran | une colonne réductible par défaut pour toutes les grilles, `clip` retiré | nouveau test responsive : échoue sur l’ancienne feuille de style, réussit sur la nouvelle |
| `dd26986` | Liens distingués par la couleur seule (WCAG 1.4.1) sur /connexion et /inscription | axe-core | liens de couleur « lien » toujours soulignés | axe : 0 violation |
| `7e09d30` | Clés React construites sur le texte dans l’analyste (risque de doublon) | revue du code | clés uniques avec l’index | tests verts |
| `7e09d30` | Le journal d’audit proposait un lien « Compte » vers des comptes supprimés (page 404) | parcours automatique des liens | lien affiché seulement si le compte existe, sinon « Compte supprimé » | parcours vert ; vérification ajoutée au test de suppression de compte |

## Limites connues

- **Navigateurs** : les tests tournent sur Chromium uniquement ; l’affichage « iPhone » est une émulation dans Chromium. Safari (WebKit) et Firefox ne sont pas testés.
- **Connecteurs** : Wikipédia est vérifié sur la vraie API (voir plus haut) ; les tests automatiques utilisent des réponses simulées. eBay n’a jamais été appelé pour de vrai : pas de clés eBay.
- **E-mails** : écrits dans des fichiers pendant les tests ; aucun envoi SMTP réel.
- **Paiement** : aucun achat Beacons réel ; Beacons n’a pas de webhook de vente, l’accès s’ouvre après vérification et enregistrement de la commande par l’administrateur (ou par import).
- **IA générative** : testée avec des réponses simulées ; aucune clé utilisée.
- **OASIS (camel-ai)** : étudié, non exécuté. Il simule des agents sociaux pilotés par un modèle de langage, ce qui demande des appels payants et ne remplace pas des tests fonctionnels. Les parcours utilisateurs sont simulés de façon déterministe par Playwright.
- **Accessibilité** : contrôle automatique ; pas de test manuel avec un lecteur d’écran.
- **Performances** : mesurées dans un conteneur, pas en production ni sur réseau mobile.
- **Exception de rédaction assumée** : un tiret cadratin sert de signe « vide » dans certaines cellules de tableau à l’écran (pas dans le texte rédigé ; les exports utilisent des cellules vides).
