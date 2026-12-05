# Administration

L’espace d’administration (`/admin`) est réservé aux rôles **admin** et **support**. Toutes les actions sensibles sont enregistrées dans le journal d’audit, avec leur auteur.

## Rôles

| Rôle | Peut |
| --- | --- |
| `user` | Utiliser l’application. Démonstration en lecture seule sans accès Premium ; données réelles et écriture avec l’accès Premium. |
| `support` | Tout consulter dans l’administration et marquer les messages comme traités. Aucune action sur l’argent, les accès, les rôles, les automatisations ou les données de démonstration. |
| `admin` | Tout ce que fait le support, plus : enregistrer, activer, rembourser, refuser des paiements ; suspendre ; changer les rôles ; lancer les automatisations ; gérer la démonstration ; supprimer des messages. |

Un administrateur ne peut pas retirer son propre rôle. Le premier administrateur se crée en ligne de commande (`npm run admin:create`).

## Routine conseillée

Chaque jour ouvré :

1. **Paiements, file « À vérifier »** : chaque ligne attend une décision.
2. **Messages** : demandes de contact, de remboursement, d’exercice des droits.
3. **Vue d’ensemble** : automatisations en échec et configuration (aucune ligne « bloquant »).

## Ventes Beacons : comment un accès s’ouvre

Beacons ne fournit **pas de webhook de vente**. L’application n’est donc jamais prévenue automatiquement d’un achat. Un accès ne s’ouvre que lorsqu’une commande **vérifiée** est enregistrée dans l’administration, au prix exact de l’offre (19,99 EUR). La page de confirmation vue par l’acheteur ne suffit jamais.

### Enregistrer une commande

1. Ouvrez la commande dans votre tableau de bord Beacons. Vérifiez : paiement réussi, montant 19,99 €, devise EUR, adresse e-mail de l’acheteur, numéro de commande.
2. Dans **Administration, Paiements**, remplissez « Enregistrer une commande vérifiée » : plateforme, numéro de commande, adresse e-mail de l’acheteur, montant payé, devise, statut, date d’achat.
3. Cochez « J’ai vérifié cette commande dans le tableau de bord Beacons ou chez le prestataire de paiement. » puis cliquez sur « Enregistrer la commande ». Une commande enregistrée n’est plus modifiable.

### Ce qui se passe ensuite

| Situation | Résultat |
| --- | --- |
| Compte existant, adresse confirmée, montant et devise exacts | Accès ouvert immédiatement pour 30 jours. Le client reçoit une alerte dans l’application. |
| Le client a déjà un accès en cours | 30 jours ajoutés **à la suite** de la période en cours. |
| Pas encore de compte avec cette adresse | Le paiement attend. L’accès s’ouvre automatiquement quand l’acheteur crée son compte avec la même adresse et la confirme. |
| Compte existant mais adresse non confirmée | File « À vérifier », motif « Adresse non confirmée ». Vous pouvez confirmer l’identité avec une note obligatoire (10 caractères minimum), par exemple après une réponse du client depuis cette adresse. |
| Montant ou devise différents de l’offre | File « À vérifier ». **Aucun accès automatique.** Décidez : rembourser dans Beacons puis enregistrer le remboursement, ou refuser. |
| Numéro de commande déjà enregistré | Ignoré : une commande ne peut ouvrir l’accès qu’une fois. |

### Import groupé

- **Depuis l’administration** : collez un JSON ou envoyez un fichier (1 Mo au maximum) dans « Importer des commandes ».
- **Par API** : `POST /api/admin/beacons/orders/import` avec l’en-tête `Authorization: Bearer <BEACONS_IMPORT_TOKEN>`. Cette route n’est **pas** appelée par Beacons : c’est vous (ou un outil que vous contrôlez, par exemple une session autorisée qui lit les commandes avec le connecteur Beacons officiel) qui l’appelez.

Format (500 commandes au maximum par envoi, montants en centimes) :

```json
{
  "orders": [
    {
      "orderId": "numéro de commande Beacons",
      "buyerEmail": "acheteur@example.com",
      "amountCents": 1999,
      "currency": "EUR",
      "status": "paid",
      "purchasedAt": "2026-12-05T10:00:00Z"
    }
  ]
}
```

Chaque commande suit exactement les mêmes contrôles que la saisie manuelle. Les doublons sont ignorés.

## Remboursements

L’argent ne transite pas par l’application : **le remboursement se fait dans Beacons** (ou chez le prestataire de paiement). Ensuite, dans Paiements, ouvrez « Traiter » sur la ligne, décrivez le remboursement dans « Remboursement fait dans Beacons » et cliquez sur « Enregistrer le remboursement ».

Effets : le paiement passe en « Remboursé », la période d’accès liée est annulée, le client reçoit une alerte, l’historique et le journal d’audit gardent la trace. Le montant du paiement n’est jamais modifié.

La politique applicable (rétractation de 14 jours, remboursement intégral sans activation, au prorata en cas d’activation) est publiée sur `/remboursement`. Elle doit être relue par un juriste avant l’ouverture.

## Refuser ou marquer en échec

Ces deux actions ne concernent que les paiements **pas encore activés**. Un paiement qui a déjà ouvert un accès se traite par remboursement.

- **Refuser** (note obligatoire) : paiement suspect ou non conforme. Aucun accès ne s’ouvre.
- **Marquer comme échoué** : paiement qui n’a pas abouti chez le prestataire.

## Suspendre un compte

Dans **Utilisateurs**, fiche du compte, carte « Suspendre l’accès Premium » : motif de 3 à 500 caractères, puis « Suspendre ». Pendant la suspension, l’accès Premium est coupé, sans toucher aux dates de la période. « Lever la suspension » rétablit l’accès s’il est encore dans sa période. Les deux actions sont tracées.

## Automatisations

**Administration, Automatisations** liste les tâches planifiées, leur fréquence, et les 50 dernières exécutions avec leurs tentatives. « Lancer maintenant » exécute une tâche immédiatement. En production, les appels planifiés passent par `/api/cron/<tâche>` avec `CRON_SECRET` (voir [Déploiement](DEPLOIEMENT.md)).

## Sources et démonstration

**Administration, Sources** montre l’état des connecteurs (Wikipédia, eBay) et permet de tout actualiser. On peut aussi recharger ou supprimer les données de démonstration, sans toucher aux données réelles.

## Journal d’audit

**Administration, Journal** : filtres par famille (paiements, authentification, utilisateurs, automatisations, démonstration, contact, compte) et par action. Aucune entrée ne peut être modifiée ou supprimée depuis l’interface. La tâche de nettoyage quotidienne supprime les entrées de plus de 12 mois, durée annoncée dans la politique de confidentialité. Les paiements et l’historique des accès de chaque client, eux, sont conservés.

## Messages

**Administration, Messages** reçoit le formulaire de contact (conservés 12 mois). Le support peut marquer un message comme traité ; seul un administrateur peut le supprimer. Répondez par e-mail depuis votre messagerie (lien fourni).

## Données personnelles (RGPD)

- **Accès et portabilité :** chaque client télécharge ses données en JSON depuis Compte.
- **Effacement :** chaque client peut supprimer son compte depuis Compte (mot de passe demandé). Ses fiches, son suivi, ses alertes et ses périodes d’accès sont supprimés. Les paiements sont conservés sans lien avec le compte (adresse de l’acheteur, montant, date), pour les obligations comptables.
- **Demande par e-mail :** vérifiez l’identité (réponse depuis l’adresse du compte) avant d’agir, répondez dans le délai légal d’un mois, et gardez une trace de la demande.
- La durée de conservation des pièces comptables et la politique de confidentialité doivent être validées avec votre comptable ou un juriste.
