# Déploiement en production

L’application n’est **pas encore déployée**. Ce guide décrit la mise en production prévue. Chaque choix qui engage une dépense (hébergeur, base gérée, SMTP, nom de domaine) revient à l’exploitant.

## Choisir l’hébergement

Il faut :

- un hébergement Node.js 22 capable de lancer un serveur long (le build autonome de Next.js) derrière HTTPS ;
- une base PostgreSQL 16+ gérée, avec sauvegardes quotidiennes et connexion chiffrée (TLS) ;
- un planificateur capable d’appeler une adresse HTTPS avec un en-tête (cron de l’hébergeur ou service externe) ;
- un serveur SMTP transactionnel avec domaine authentifié (SPF, DKIM, DMARC).

Avant de choisir, vérifiez dans les conditions officielles de chaque fournisseur : l’usage commercial autorisé par l’offre retenue, la localisation des données (Union européenne recommandée pour le RGPD), un contrat de sous-traitance (DPA) disponible, et le prix réel. Le nom de l’hébergeur et son adresse vont dans les mentions légales (`LEGAL_HOST_NAME`, `LEGAL_HOST_ADDRESS`).

## Variables d’environnement

Déclarez-les chez l’hébergeur, jamais dans le dépôt. Elles doivent être disponibles **pendant le build et à l’exécution**. Liste complète : [`.env.example`](../.env.example).

Indispensables avant l’ouverture :

| Variable | Remarque |
| --- | --- |
| `DATABASE_URL` | Base gérée, avec `sslmode=require` si le fournisseur le demande |
| `BETTER_AUTH_SECRET` | 32 caractères aléatoires ou plus, propre à la production |
| `APP_URL` | `https://votre-domaine` (les cookies sont `Secure` en production) |
| `CRON_SECRET` | 32 caractères ou plus |
| `SMTP_URL`, `MAIL_FROM`, `SUPPORT_EMAIL` | Sans SMTP, aucun client ne peut confirmer son adresse ni réinitialiser son mot de passe |
| `LEGAL_*` | Identité de l’éditeur, médiateur, hébergeur, mention de TVA |
| `ACTIVATION_DELAY_TEXT` | Délai d’activation que vous vous engagez à tenir |
| `BEACONS_PRODUCT_URL` | Seulement après publication validée du produit Beacons |

À ne **jamais** définir en production : `AUTH_RATE_LIMIT`, `MAIL_OUTBOX_DIR`, `ADMIN_PASSWORD` (sauf le temps de créer l’administrateur). La page d’administration signale ces erreurs de configuration.

## Construire et lancer

```bash
npm ci
```

```bash
npm run build:standalone
```

Le dossier `.next/standalone` contient alors tout ce qu’il faut pour l’exécution (`server.js`, les dépendances utiles, `.next/static` et `public`). Lancez-le avec :

```bash
PORT=3000 HOSTNAME=0.0.0.0 node .next/standalone/server.js
```

`next start` n’est pas prévu pour ce mode de build.

## Migrations

Les migrations s’exécutent depuis le dépôt complet (elles utilisent `tsx` et Drizzle), avec la `DATABASE_URL` de production, **avant** de démarrer la nouvelle version :

```bash
npm run db:migrate
```

Elles sont idempotentes. Faites une sauvegarde de la base avant toute migration.

Puis créez l’administrateur une seule fois (voir [Installation](INSTALLATION.md)). Ne chargez les données de démonstration en production que si vous voulez montrer la démonstration aux comptes gratuits : elles restent séparées et signalées.

## Automatisations

Programmez ces appels HTTPS avec l’en-tête `Authorization: Bearer <CRON_SECRET>` (GET ou POST) :

| Adresse | Fréquence | Rôle |
| --- | --- | --- |
| `/api/cron/expire_subscriptions` | toutes les heures | Passe en « Expiré » les accès échus et prévient les clients (le contrôle d’accès vérifie de toute façon les dates à chaque requête) |
| `/api/cron/recompute_scores` | chaque jour | Recalcule tous les scores (la fraîcheur compte) |
| `/api/cron/refresh_connectors` | chaque jour | Interroge Wikipédia et eBay pour les produits concernés, si configurés |
| `/api/cron/purge` | chaque jour | Nettoie caches, compteurs, sessions et jetons expirés, historique de consultation de plus de 180 jours, journal d’audit et messages de plus de 12 mois |

Chaque exécution est enregistrée (avec ses nouvelles tentatives en cas d’échec) dans Administration, Automatisations, où l’on peut aussi la relancer. Une réponse 500 signale un échec après toutes les tentatives.

Connecteurs externes :

- Wikimedia demande un en-tête User-Agent avec un contact réel. Renseignez `CONNECTOR_CONTACT_URL` (sinon l’application indique `APP_URL/contact`).
- Si l’hébergement impose un proxy sortant, définissez `NODE_USE_ENV_PROXY=1` : sans cela, le `fetch` de Node ignore `HTTPS_PROXY` et les connecteurs échouent avec « Service injoignable ». Constaté et vérifié avec Node 22.23.

## Sécurité en production

- HTTPS obligatoire. L’en-tête HSTS est envoyé (2 ans, sous-domaines inclus) : ne l’activez sur votre domaine que si tous ses sous-domaines sont en HTTPS.
- La CSP est générée à chaque requête avec un nonce (`proxy.ts`). Si vous ajoutez un script tiers, il faut l’autoriser explicitement.
- Restreignez l’accès réseau de la base à l’hébergeur de l’application.
- Gardez les dépendances à jour (`npm audit`) et redéployez après chaque correctif de sécurité.

## Après le déploiement

1. Vérifiez Administration, Vue d’ensemble : aucune ligne « bloquant » dans la configuration.
2. Créez un compte client de test, confirmez l’adresse par e-mail réel, réinitialisez le mot de passe.
3. Appelez une automatisation avec le jeton et vérifiez son historique.
4. Contrôlez les pages légales : plus aucune mention « à compléter ».
5. Seulement ensuite, et après validation, renseignez `BEACONS_PRODUCT_URL`.

## Sauvegardes et reprise

- Sauvegarde quotidienne de la base, conservée au moins 30 jours, avec un test de restauration avant l’ouverture.
- Le montant et la devise d’un paiement enregistré ne sont jamais modifiés : un remboursement ou un refus change son statut, avec une entrée dans l’historique du client et dans le journal d’audit.
