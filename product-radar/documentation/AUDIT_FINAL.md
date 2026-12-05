# Audit final avant ouverture aux clients payants

Date : 5 décembre 2026. Objet : PRODUCT RADAR, offre PRODUCT RADAR PREMIUM (19,99 € pour 30 jours d’accès, paiement unique, aucun renouvellement automatique).

Méthode : chaque constat repose sur une vérification exécutée et reproductible (commandes et résultats détaillés dans le [rapport qualité](../QUALITY_REPORT.md)). Aucun paiement réel n’a été effectué, aucune donnée réelle n’a été modifiée ou supprimée, aucun service tiers n’a été sollicité de façon destructive. Le compte Beacons n’a été consulté qu’en lecture, pendant l’étude préalable. Rien n’a été publié.

## Décision

> # CORRECTIONS NÉCESSAIRES AVANT LA BÊTA

Le logiciel lui-même ne présente **aucun défaut critique ouvert** : tous les défauts trouvés pendant l’audit ont été corrigés et vérifiés à nouveau. Mais cinq conditions de lancement **bloquantes** restent ouvertes. Ce sont des actions de l’exploitant, pas du code. Tant qu’elles ne sont pas réglées, on ne peut ni encaisser légalement, ni livrer correctement l’accès acheté. La règle de l’audit interdit de conclure « prêt » dans cette situation.

## Scores par phase

| Phase | Score | Constat principal |
| --- | --- | --- |
| 1. Pages | 90 / 100 | 39 pages et 9 routes d’API construites ; 108 adresses parcourues sans erreur ; codes 404 corrects ; pages légales encore en brouillon (attendu) |
| 2. Fonctions | 85 / 100 | Tous les modules fonctionnent et sont testés ; connecteur Wikipédia vérifié sur la vraie API ; eBay et IA générative testés seulement avec des réponses simulées |
| 3. Scénarios Premium | 95 / 100 | Activation, cumul, expiration, rachat, remboursement, suspension, cas limites : tous testés |
| 4. Paiement en environnement de test | 70 / 100 | Logique interne entièrement testée ; achat Beacons réel impossible à tester tant que le produit et le moyen de paiement ne sont pas configurés |
| 5. Sécurité | 85 / 100 | Droits vérifiés côté serveur, isolation entre clients, protection contre les requêtes d’un autre site, cookies, en-têtes ; pas de double authentification pour l’administration, pas de test d’intrusion externe |
| 6. Performances | 85 / 100 | Premier octet de 9 à 46 ms, LCP inférieur à 200 ms, 215 à 250 Ko par page ; mesuré en conteneur seulement |
| 7. Affichage mobile | 85 / 100 | Défaut majeur trouvé et corrigé (13 pages coupées) ; 0 px hors écran à 390 et 320 px ; émulation Chromium seulement |
| 8. Fiabilité | 75 / 100 | Nouvelles tentatives, transactions, imports idempotents, refus par défaut si la base tombe ; pas encore de surveillance ni de sauvegardes (non déployé) |
| 9. Tests automatisés | 85 / 100 | 78 tests Vitest et 54 tests de bout en bout, tous verts ; Chromium seulement ; aucune intégration continue ne lance ces tests (celle du dépôt couvre seulement le projet parent) |
| 10. Corrections et historique | 95 / 100 | 10 défauts corrigés, chacun tracé (commit, cause, vérification) |
| 11. Parcours simulé de 30 jours | 95 / 100 | Joué de bout en bout sur le build de production avec avance du temps simulée |
| 12. Préparation au lancement | 30 / 100 | Non déployé, pas d’e-mails réels, identité légale incomplète, textes légaux non relus, vente Beacons non configurée |
| **Moyenne** | **81 / 100** | La moyenne ne décide pas : un seul point bloquant suffit à empêcher l’ouverture |

## Détail des phases

### 1. Pages

- Build : 53 entrées, dont 39 pages (13 publiques, 18 dans l’application, 8 dans l’administration) et 9 routes d’API.
- Parcours automatique des liens : 12 adresses publiques, 69 dans l’application (exports compris) et 27 dans l’administration. Aucune erreur, aucun lien factice (`#`, `javascript:`), et la session reste ouverte après le parcours : aucun lien ne modifie l’état par une simple visite.
- Corrigé pendant l’audit : le journal d’audit proposait un lien vers des comptes supprimés (page 404). Le parcours l’a trouvé.
- Une adresse inconnue répond 404 en français, aussi à l’intérieur de l’application. Corrigé pendant l’audit : elle répondait 200.
- Point ouvert (non bloquant pour le code) : les pages légales affichent « à compléter » tant que l’identité de l’éditeur n’est pas renseignée.

### 2. Fonctions

- Découverte, fiches, favoris, suivi (ordre, notes, historique), alertes, comparateur (2 à 5 produits, conclusion sans prévision de ventes), analyste (faits, estimations, hypothèses, recommandations, aucun chiffre non sourcé), exports PDF et CSV, import CSV ligne par ligne, sources documentées : testés.
- Score Radar et tendances : règles déterministes testées et documentées ([SCORING.md](SCORING.md)).
- Limites : connecteur eBay jamais appelé pour de vrai (pas de clés) ; Wikipédia vérifié sur la vraie API le 5 décembre 2026 (voir le rapport qualité) ; mode IA génératif testé seulement avec des réponses simulées (aucune clé utilisée).

### 3. Scénarios Premium

Testés en base réelle (Vitest) et dans le navigateur (Playwright) :

- aucun accès sans paiement vérifié, même avec une fausse page de retour de paiement ;
- 30 jours ouverts à partir de l’activation ; rachat pendant l’accès ajouté à la suite ;
- montant ou devise différents, commande en double, paiement en attente ou échoué : aucun accès ;
- achat avant la création du compte : accès ouvert à la confirmation de l’adresse ;
- adresse non confirmée : confirmation d’identité par un administrateur, avec une note tracée ;
- remboursement : période annulée, client prévenu ; suspension : accès coupé puis rétabli ;
- le support consulte sans pouvoir agir sur l’argent ni sur les accès.

### 4. Paiement en environnement de test uniquement

- Aucun paiement réel. Les commandes de test ont été enregistrées dans une base dédiée et jetable.
- Beacons ne fournit pas de webhook de vente. L’accès s’ouvre quand un administrateur enregistre une commande vérifiée, ou par l’import protégé par jeton. Ce fonctionnement est décrit tel quel aux clients et dans la documentation.
- Non testable aujourd’hui : l’achat réel sur Beacons (produit non créé, moyen de paiement non connecté). C’est la raison du score.

### 5. Sécurité

Vérifié par les tests :

- **Accès** : redirection sans session ; administration refusée aux clients ; fiche privée d’un autre client invisible (page, modification, PDF, CSV, comparaison) ; exports refusés sans session (401).
- **Session et requêtes** : cookie HttpOnly, SameSite=Lax et Secure ; modification de compte refusée depuis un autre site (avec contre-épreuve depuis le site) ; paramètre de redirection limité au site.
- **Comptes** : réponse neutre à une demande de réinitialisation pour une adresse inconnue.
- **Protections générales** : en-têtes de sécurité et CSP à nonce présents ; automatisations et import protégés par jeton.

Points ouverts :

- **Comptes administrateur** : pas de double authentification. Recommandé avant d’ajouter un deuxième administrateur.
- **Test d’intrusion** : aucun test externe.
- **Dépendances** : 4 alertes modérées limitées à l’outillage de développement, absentes du build de production.

### 6. Performances

- Pages : premier octet de 9 à 46 ms et plus grand élément affiché entre 76 et 172 ms, en local.
- Poids : 147 à 150 Ko de JavaScript compressé par page.
- Sous 10 requêtes simultanées, page la plus lourde (fiche produit) : médiane 264 ms, 95e centile 344 ms, aucune erreur.
- Limite : mesures en conteneur, sans réseau mobile ni CDN. À refaire après le déploiement.

### 7. Affichage mobile

- **Défaut trouvé** en relisant les captures d’écran : sur téléphone, 13 pages sur 35 étaient plus larges que l’écran. Le contenu était coupé sans barre de défilement, donc inaccessible. L’ancien test ne le voyait pas, parce que `overflow-x: clip` sur `body` masquait le débordement.
- **Correction** : une colonne réductible par défaut pour toutes les grilles, et retrait du `clip`.
- **Vérification** : le nouveau test mesure chaque élément sur deux téléphones (390 et 320 px) et 36 pages. Il échoue sur l’ancienne feuille de style et réussit sur la nouvelle.
- **Limite** : émulation dans Chromium, pas de vrai Safari iOS.

### 8. Fiabilité

- Automatisations : nouvelles tentatives avec attente croissante, chaque tentative enregistrée et reliée ; relance possible depuis l’administration.
- Paiements : transactions avec verrouillage de ligne ; contrainte d’unicité sur le numéro de commande ; import idempotent.
- Contrôle d’accès recalculé à chaque requête : un accès expiré est refusé même si la tâche planifiée n’a pas encore tourné.
- Base injoignable : pages publiques servies, accès privé refusé, réponses 500 sans aucun détail technique.
- Points ouverts : pas de surveillance des erreurs ni d’alerte, pas de sauvegardes (application non déployée).

### 9. Tests automatisés

- 78 tests Vitest et 54 tests Playwright, tous verts, sur le build de production autonome avec une base recréée à chaque exécution.
- Contrôles d’accessibilité (axe-core), d’affichage mobile, de liens et de sécurité inclus dans la suite.
- Points ouverts : Chromium seulement ; aucune intégration continue ne lance ces tests à chaque modification. Le fichier `.github/workflows/ci.yml` du dépôt teste uniquement les espaces de travail du projet parent (`shared`, `server`, `client`, `cli`), pas `product-radar`.

### 10. Corrections et historique

10 défauts corrigés et vérifiés, listés avec leur commit dans le [rapport qualité](../QUALITY_REPORT.md#historique-des-corrections). Les deux plus importants ont été trouvés pendant cet audit :

- la page coupée sur téléphone ;
- le code 200 renvoyé pour une fiche privée.

Une erreur de manipulation pendant l’audit a été rattrapée sans conséquence : la feuille de style locale vidée par une commande a été restaurée depuis une copie, avant tout commit.

### 11. Parcours simulé de 30 jours

Joué de bout en bout dans le navigateur, sur le build de production (`tests/e2e/premium.spec.ts`) :

1. Aucun accès avant paiement, même avec une fausse page de retour de paiement.
2. Commande vérifiée par l’administrateur : 30 jours ouverts à partir de l’activation, date de fin exacte affichée au client, alerte « Accès Premium activé ».
3. Utilisation : création d’une fiche, ajout d’un relevé, score recalculé, favoris, suivi, exports CSV et PDF, comparateur, import CSV.
4. Rachat pendant l’accès : 30 jours ajoutés à la suite.
5. Le temps avance de 61 jours (dates décalées en base), puis la tâche d’expiration tourne. Résultat : accès « Expiré », fonctions Premium refusées, alerte « Accès Premium terminé » avec la mention qu’aucun prélèvement n’a eu lieu ; exactement 2 paiements enregistrés.
6. Rachat volontaire : accès rouvert, données du client conservées.
7. Remboursement enregistré : période annulée, client prévenu.
8. Historique complet visible par l’administrateur.

Limite : le temps est simulé en décalant les dates, et les e-mails sont écrits dans des fichiers.

### 12. Préparation au lancement

Voir les points bloquants ci-dessous.

## Points bloquants (à régler avant toute bêta payante)

| N° | Point | Pourquoi c’est bloquant | Qui |
| --- | --- | --- | --- |
| B1 | Déploiement : hébergement Node.js en HTTPS, base PostgreSQL gérée avec sauvegardes, variables de production, tâches planifiées ([guide](DEPLOIEMENT.md)) | Le service n’existe pas encore en ligne | Exploitant |
| B2 | Envoi d’e-mails réel (SMTP avec domaine authentifié) | Sans lui, aucun client ne peut confirmer son adresse ni réinitialiser son mot de passe | Exploitant |
| B3 | Identité légale complète (`LEGAL_*` : éditeur, statut, adresse, SIRET, directeur de publication, TVA, médiateur, hébergeur) et relecture juridique des conditions de vente, de la politique de remboursement et de la politique de confidentialité | Vente à des consommateurs impossible légalement sans ces mentions | Exploitant et juriste |
| B4 | Vente Beacons : moyen de paiement connecté, produit créé puis publié **après validation explicite**, lien renseigné (`BEACONS_PRODUCT_URL`), achat réel de test puis remboursement | Aucun encaissement possible aujourd’hui ; le parcours réel n’a jamais été joué | Exploitant (avec validation) |
| B5 | Délai d’activation décidé et affiché (`ACTIVATION_DELAY_TEXT`), et organisation de la vérification des commandes (qui vérifie, à quelle fréquence) | Sans webhook, chaque accès dépend d’une vérification humaine : le délai promis doit être tenable | Exploitant |

## À faire rapidement, sans bloquer une bêta contrôlée

1. Surveillance des erreurs et alertes : réponses 500, automatisations en échec.
2. Intégration continue : lancer les tests à chaque modification.
3. Double authentification pour les comptes administrateur.
4. Tests sur Safari (WebKit), Firefox et de vrais téléphones.
5. Essai réel du connecteur eBay : clés eBay nécessaires (Wikimedia vérifié le 5 décembre 2026).
6. Décision sur le mode IA génératif : clé et budget.
7. Mise à jour de `drizzle-kit` quand il ne dépendra plus de l’ancien esbuild.

## Condition pour passer à « PRÊT POUR UNE PHASE DE BÊTA CONTRÔLÉE »

1. B1 à B5 réglés.
2. La liste « Après le déploiement » de [DEPLOIEMENT.md](DEPLOIEMENT.md) passe sur l’environnement de production.
3. Administration, Vue d’ensemble : aucune ligne « Bloquant ».
4. Un achat réel de bout en bout par l’exploitant : achat sur Beacons, vérification, activation, remboursement.
5. La suite de tests complète, relancée sur la version déployée, reste verte.

Une fois ces conditions remplies, une bêta limitée à quelques clients, avec vérification quotidienne des commandes, est raisonnable.
