# Étude Beacons : possibilités réelles et autorisations

Statut : **étape A (préparation)**. Rien n’a été publié, aucun produit n’a été créé sur Beacons et le compte n’a pas été modifié.

Date de l’étude : décembre 2026. La première version a été rédigée sans accès au centre d’aide Beacons (help.beacons.ai) ni au forum de suggestions (beaconsai.canny.io), bloqués par la politique réseau de l’environnement de développement. Le 5 décembre 2026, ces pages et les tarifs Stripe ont été relus depuis un environnement autorisé : les frais et l’état de la demande de webhook sont confirmés ci-dessous. Les points encore marqués « non vérifié » n’ont pas été relus sur une page officielle.

## 1. Ce que Beacons permet réellement

| Besoin | Possible ? | Détail |
| --- | --- | --- |
| Vendre un produit numérique à prix fixe | Oui | Type « produit numérique » (`digital-products`), prix en centimes, devise choisie par produit (`eur`). |
| Paiement unique sans renouvellement | Oui | Le produit numérique est un achat unique. Le type « membership » (abonnement récurrent) existe mais n’est pas utilisé. |
| Durée d’accès de 30 jours côté Beacons | Partiel | Le paramètre `access_duration_days` limite l’accès au contenu livré par Beacons. L’accès Premium à PRODUCT RADAR est contrôlé par l’application elle-même, côté serveur. |
| Afficher « 19,99 € pour 30 jours d’accès » et « Paiement unique — aucun renouvellement automatique » | Oui | Dans la description, la fiche et l’e-mail de confirmation (voir `PAGE_DE_VENTE.md`). |
| Pas de prix barré ni de fausse réduction | Oui | `include_strikethrough_price: false`, aucun code promo créé. |
| Page « bientôt disponible » sans paiement | Oui | `waitlist_enabled: true` remplace le paiement par une liste d’attente. |
| API publique Beacons | **Non** | Aucune API publique documentée. |
| Webhook de vente | **Non** | Aucun webhook ni déclencheur Zapier de vente. Relu le 5 décembre 2026 : la demande publique « Enable Post-Purchase Trigger Support for Zapier (Product-Specific Webhooks) » est toujours au statut « open » (41 votes, 21 commentaires). |
| Lecture des commandes | Oui, via le connecteur officiel | Le connecteur Beacons pour Claude (MCP officiel) fournit `list_store_orders` : état de la commande, e-mail de l’acheteur, montants. C’est une lecture faite par une session autorisée par le propriétaire du compte, pas un webhook. |
| Création et modification de produit | Oui, via le connecteur officiel | `update_store_product` renvoie d’abord une proposition et un jeton de confirmation valable 10 minutes. Rien n’est créé sans cette confirmation. |
| Mode test des paiements | **Non trouvé** | Aucun mode test documenté. Un achat sur la page publiée est un vrai paiement. |
| Lien de livraison | Oui | Le lien envoyé après achat reste valable 7 jours (non vérifié). |

## 2. Conséquence pour l’activation de l’accès Premium

Sans webhook, l’application ne peut pas être prévenue automatiquement d’une vente. Il n’existe aucune intégration automatique officielle, et le projet n’en simule pas.

Méthode retenue, documentée dans `PARCOURS_CLIENT.md` :

1. L’acheteur paie sur Beacons, puis crée son compte PRODUCT RADAR avec la même adresse e-mail.
2. Son compte affiche « Paiement en attente de vérification ». Aucune page de retour ne donne accès au Premium.
3. Un administrateur vérifie la commande dans le tableau de bord Beacons (ou via le connecteur officiel `list_store_orders`) et l’enregistre dans l’espace d’administration : numéro de commande, e-mail, montant, date.
4. L’application contrôle le montant (19,99 €, devise EUR) et l’unicité du numéro de commande, puis active 30 jours sur le compte dont l’adresse e-mail est vérifiée et identique. Sinon la commande passe en « à examiner ».
5. Option assistée : une session autorisée par le propriétaire lit les commandes via le connecteur officiel et les envoie à l’API d’import protégée par jeton (`POST /api/admin/beacons/orders/import`). L’import est idempotent : une commande déjà traitée n’est jamais activée deux fois.

## 3. Autorisations et vérifications nécessaires avant publication

| Point | État | Action humaine |
| --- | --- | --- |
| Conditions d’utilisation Beacons | À lire et accepter par le titulaire | Lire les conditions vendeur (beacons.ai/terms) et la politique de paiement. |
| Âge du titulaire | **Non confirmé** | Confirmer que le titulaire du compte est majeur ou dispose de l’autorisation requise par Beacons et par le prestataire de paiement. |
| Moyen d’encaissement | **Non connecté** | Connecter Stripe ou PayPal dans Beacons (Store, Payouts). Sans cela, aucune vente ne peut être encaissée. |
| Conditions du prestataire de paiement | À accepter | Accepter les conditions Stripe ou PayPal lors de la connexion ; vérifier l’éligibilité des logiciels en ligne. |
| Identité du vendeur | **À fournir** | Statut (micro-entreprise ou société), numéro SIREN/SIRET, adresse : obligatoires pour vendre en France. |
| TVA | **À déterminer** | Franchise en base ou TVA collectée ; règles du guichet unique (OSS) pour les clients particuliers de l’UE. |
| Documents légaux | Brouillons dans l’application | Mentions légales, conditions de vente, politique de remboursement (droit de rétractation de 14 jours, renonciation pour un contenu numérique fourni immédiatement), confidentialité, médiateur de la consommation : à faire valider par un professionnel du droit. |
| Application en ligne | **Non déployée** | L’acheteur doit pouvoir créer son compte à une adresse publique avant toute vente. |
| Assistant IA | Mode sans clé par défaut | Le mode déterministe fonctionne sans frais. Le mode génératif demande une clé API payante : décision de dépense à prendre. |
| Frais | Relus le 5 décembre 2026 sur les pages officielles | Commission Beacons : 9 % avec les offres Free et Creator, 0 % avec Creator Plus (30 $ par mois). Stripe France : 1,5 % + 0,25 € (carte standard de l’EEE), 2,8 % + 0,25 € (carte premium de l’EEE). À confirmer pour votre compte : votre offre et les frais réellement appliqués à vos ventes (voir `config/fees.ts`). |

Tant que les points « non connecté », « non confirmé », « à fournir » et « non déployée » restent ouverts, la publication en vente est bloquée. La seule publication possible sans risque est une page « bientôt disponible » sans paiement, et elle demande aussi votre validation.

## 4. Sources consultées

- Connecteur officiel Beacons (outils `get_account`, `list_connections`, `get_store_settings`, `list_store_products`, description de `update_store_product` et `list_store_orders`) : lecture seule, aucune écriture.
- Centre d’aide Beacons, article « Beacons Pricing Plans » (help.beacons.ai/en/articles/4695681, modifié le 17 novembre 2026), relu le 5 décembre 2026.
- Tarifs Stripe France (stripe.com/fr/pricing), relus le 5 décembre 2026.
- Forum de suggestions Beacons, demande « Enable Post-Purchase Trigger Support for Zapier (Product-Specific Webhooks) » (beaconsai.canny.io), relue le 5 décembre 2026.

## 5. Ce que le projet ne fait pas

- Pas de faux webhook, pas de simulation de paiement, pas de contournement des protections Beacons.
- Pas d’activation Premium à partir d’une page de retour de paiement.
- Pas de publication, de création de produit ni de modification du compte Beacons sans validation explicite.
- Pas de données personnelles du compte (identifiant, e-mail, réseaux) dans le dépôt Git, qui est public.
