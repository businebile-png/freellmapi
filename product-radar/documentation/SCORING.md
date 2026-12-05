# Règles du Score Radar et des tendances

Ce document décrit exactement le calcul fait par le code (version de règles `2026.12-1`). Source : [`features/scoring/radar-score.ts`](../features/scoring/radar-score.ts) et [`features/trends/trend.ts`](../features/trends/trend.ts). Toute modification de ces règles doit changer `SCORE_VERSION` et ce document.

Le Score Radar mesure l’intérêt d’**étudier** un produit à partir des données disponibles. Ce n’est ni une prévision de ventes ni une garantie de rentabilité.

## Principes

- **Transparence :** chaque critère affiche ses points, les données utilisées, les points positifs, les points négatifs et ce qui manque.
- **Aucune donnée inventée :** un critère sans données suffisantes vaut **0 point** et ajoute une ligne de pénalité « données insuffisantes, 0 sur N ».
- **Plafond :** si moins de **4 critères sur 6** ont des données suffisantes, le score affiché est **plafonné à 50** (quand le total brut dépasse 50). La raison du plafond est affichée.
- **Confiance :** somme des maximums des critères suffisants, divisée par 100. Par exemple, si la tendance, la demande, la concurrence et la stabilité sont suffisantes : 25 + 20 + 20 + 10 = 75 %.
- **Recalcul :** à chaque saisie, import ou actualisation de connecteur pour le produit concerné, et chaque jour pour tous les produits (la fraîcheur des données compte). Un nouvel instantané d’historique n’est enregistré que si les données d’entrée, le total, la tendance ou la version des règles changent.
- **Fenêtre des offres concurrentes :** seules les offres relevées dans les **180 derniers jours** comptent.

## Les 6 critères (total 100)

### 1. Dynamique de tendance (25 points)

Série utilisée, par ordre de priorité : intérêt de recherche, indice de demande, consultations Wikipédia, volume d’articles de presse.

- Suffisant si la tendance n’est pas « Données insuffisantes » (voir plus bas).
- Points = `12,5 + variation × 25`, borné entre 0 et 25. La variation est l’écart relatif entre la moyenne de la période récente et celle de la période précédente (+20 % donne 12,5 + 5 = 17,5).
- Si la période précédente vaut zéro (variation non calculable) : 20 points.
- Tendance « Émergent » : +2,5 points (sans dépasser 25).

### 2. Demande observée (20 points)

- **Base** (une seule source, dans cet ordre) :
  - indice de demande ou intérêt de recherche : niveau moyen des 30 derniers jours relevés (sur 100) × 20 / 100 ;
  - sinon consultations Wikipédia : `20 × log10(moyenne quotidienne + 1) / log10(5001)`, borné à 20 (5 000 consultations par jour donnent le maximum).
- **Bonus avis clients** (au moins 2 relevés du nombre d’avis) : jusqu’à 4 points, `4 × log10(nouveaux avis par mois + 1) / log10(501)`.
- Suffisant s’il existe une base ou un bonus positif. Total borné à 20.

### 3. Concurrence (20 points)

- Nombre d’offres `n` : dernier relevé du nombre d’annonces (ou de vendeurs) ; sinon nombre de concurrents distincts enregistrés sur 180 jours (le site signale alors que le marché peut en compter davantage).

| n | Points |
| --- | --- |
| 5 ou moins | 20 |
| 6 à 20 | 16 |
| 21 à 50 | 12 |
| 51 à 200 | 8 |
| 201 à 1 000 | 4 |
| plus de 1 000 | 2 |

- Concurrents installés : −4 si le nombre médian d’avis des offres est d’au moins 1 000, −2 s’il est d’au moins 300.

### 4. Potentiel de différenciation (15 points)

Suffisant avec au moins 3 offres concurrentes notées ou 3 offres avec un prix.

- Note moyenne des concurrents (au moins 3 notes) : 3,8 ou moins → 8 ; 4,2 ou moins → 5 ; 4,5 ou moins → 2 ; au-delà → 0.
- Dispersion des prix (coefficient de variation, au moins 3 prix) : 40 % ou plus → 7 ; 25 % ou plus → 4 ; 10 % ou plus → 2 ; sinon 0.

### 5. Stabilité des données (10 points)

Suffisant dès qu’une source a des relevés.

- Nombre de sources avec données : 3 ou plus → 4 ; 2 → 3 ; 1 → 1.
- Fiabilité moyenne des sources (note de 1 à 5) : `((moyenne − 1) / 4) × 3`.
- Fraîcheur du dernier relevé : 14 jours ou moins → 3 ; 45 jours ou moins → 1,5 ; au-delà → 0.

### 6. Risques commerciaux (10 points)

Suffisant avec une tendance exploitable ou au moins 2 relevés de prix. Départ à 10 points, puis :

| Signal | Retrait |
| --- | --- |
| Produit réglementé | −3 |
| Fragile, sensible à la propriété intellectuelle, saisonnier, encombrant | −2 chacun |
| Tendance en baisse | −3 |
| Variabilité de la série d’intérêt supérieure à 50 % | −2 |
| Variation des prix relevés supérieure à 30 % | −2 |

Borné entre 0 et 10.

## Lecture du total

| Score | Libellé affiché |
| --- | --- |
| 70 et plus | Opportunité à étudier en priorité |
| 50 à 69 | Opportunité à approfondir |
| 30 à 49 | Signaux faibles |
| moins de 30 | Peu favorable en l’état |

Le total est la somme des points arrondie à l’entier ; chaque critère est arrondi au dixième.

## Classification des tendances

Appliquée à la série choisie pour le critère 1.

1. **Données insuffisantes** s’il y a moins de **8 relevés** ou s’ils couvrent moins de **28 jours**.
2. Fenêtre = la plus petite valeur entre **90 jours** et la moitié de la durée couverte. On compare la moyenne de la fenêtre récente à celle de la fenêtre précédente, de même durée. Chaque fenêtre doit contenir au moins **3 relevés**, sinon « Données insuffisantes » (relevés trop irréguliers).
3. Classement :
   - **Émergent** : hausse d’au moins **50 %** à partir d’une base faible (moyenne précédente au plus égale à 25 % du maximum de la série) ; ou base nulle suivie de valeurs positives ;
   - **En progression** : hausse d’au moins **15 %** ;
   - **En baisse** : baisse d’au moins **15 %** ;
   - **Stable** : entre les deux (ou base et période récente nulles).
4. La **variabilité** (coefficient de variation des valeurs des deux fenêtres) sert au critère Risques.

Chaque classement affiche sa justification : les deux moyennes, leurs dates et la variation.

## Ce que le score ne fait pas

- Il ne prédit ni ventes, ni chiffre d’affaires, ni marge.
- Il n’utilise aucune donnée que l’utilisateur ou une source autorisée n’a pas fournie.
- Il ne mélange jamais données de démonstration et données réelles.
