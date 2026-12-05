# Installation (poste de développement)

## Prérequis

- Node.js 22 et npm
- PostgreSQL 16 ou plus récent
- Pour les tests de bout en bout : Chromium et Playwright 1.63 (`npx playwright install chromium` si votre poste n’en a pas)

## 1. Bases de données

Créez un utilisateur et trois bases : une pour l’application, une pour les tests Vitest (son nom doit contenir `test`), une pour les tests Playwright (son nom doit contenir `e2e`). Les deux bases de test sont **vidées ou recréées** à chaque exécution : n’y mettez jamais de données réelles.

```bash
sudo -u postgres psql -c "CREATE ROLE radar LOGIN PASSWORD 'choisissez-un-mot-de-passe';"
```

```bash
sudo -u postgres psql -c "CREATE DATABASE product_radar OWNER radar;" -c "CREATE DATABASE product_radar_test OWNER radar;" -c "CREATE DATABASE product_radar_e2e OWNER radar;"
```

## 2. Dépendances et configuration

```bash
npm ci
```

```bash
cp .env.example .env.local
```

Dans `.env.local`, renseignez au minimum :

| Variable | Valeur |
| --- | --- |
| `DATABASE_URL` | `postgresql://radar:<mot de passe>@localhost:5432/product_radar` |
| `BETTER_AUTH_SECRET` | 32 caractères aléatoires ou plus (`openssl rand -base64 48`) |
| `APP_URL` | `http://localhost:3000` |

Toutes les autres variables sont décrites dans [`.env.example`](../.env.example). Sans SMTP en développement, les e-mails (confirmation d’adresse, réinitialisation) s’affichent dans la console du serveur.

## 3. Schéma, démonstration et administrateur

```bash
npm run db:migrate
```

```bash
npm run db:seed-demo
```

Les données de démonstration décrivent un marché fictif et sont marquées comme telles partout. Pour les retirer : `npm run db:seed-demo -- --purge`.

Créez le premier administrateur. Le mot de passe passe par une variable d’environnement le temps de la commande, jamais par un fichier du dépôt :

```bash
ADMIN_EMAIL=vous@exemple.fr ADMIN_PASSWORD='au-moins-12-caracteres' npm run admin:create
```

Pour promouvoir un compte existant : `npm run admin:create -- --promote vous@exemple.fr`.

## 4. Lancer l’application

```bash
npm run dev
```

- Site public : http://localhost:3000
- Application : http://localhost:3000/app (après inscription ou connexion)
- Administration : http://localhost:3000/admin (rôles `admin` et `support`)

## 5. Vérifications

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
TEST_DATABASE_URL="postgresql://radar:<mot de passe>@localhost:5432/product_radar_test" npm test
```

Les tests de bout en bout tournent sur le **build de production autonome**. Construisez-le d’abord, puis lancez Playwright (il prépare lui-même la base e2e, crée un administrateur de test et démarre le serveur sur le port 3100) :

```bash
npm run build
```

```bash
E2E_DATABASE_URL="postgresql://radar:<mot de passe>@localhost:5432/product_radar_e2e" npm run test:e2e
```

## Problèmes fréquents

| Symptôme | Cause et solution |
| --- | --- |
| `Invalid server environment` au démarrage | Une variable obligatoire manque ou est trop courte : relisez le message, il nomme la variable. |
| `TEST_DATABASE_URL must point to a database whose name contains 'test'` | Garde-fou : la base de test doit avoir « test » dans son nom. |
| Pas d’e-mail reçu en développement | Normal sans SMTP : le message et son lien sont dans la console du serveur. |
| Trop de tentatives de connexion | Les limites de tentatives sont actives ; attendez la fin de la fenêtre indiquée. |
