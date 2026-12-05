# Parcours client et activation de l’accès Premium

Ce document décrit le parcours réel, sans intégration automatique inventée.

## Vue d’ensemble

```
Page Beacons ──paiement──▶ Beacons + Stripe/PayPal
     │                              │
     │ e-mail de confirmation       │ commande « completed »
     ▼                              ▼
Création du compte          Vérification par un administrateur
(même e-mail, vérifié)      (tableau de bord Beacons ou connecteur officiel)
     │                              │
     └──────────────▶ Espace admin : enregistrement de la commande
                                    │
                        contrôles serveur (montant, devise, unicité, e-mail)
                                    │
                      ┌─────────────┴──────────────┐
                      ▼                            ▼
              30 jours activés              « À examiner »
              (journal + événement)         (aucun accès accordé)
```

## Étapes détaillées

1. **Achat** sur la page Beacons : 19,99 € en une fois, sans renouvellement. Beacons affiche le message après achat et envoie l’e-mail de confirmation, qui indiquent tous deux de créer un compte avec la même adresse e-mail.
2. **Inscription** sur `/inscription`. Le compte est créé sans accès Premium. La page Abonnement indique « Aucun accès Premium » ou « Paiement en attente de vérification » si une commande correspondante a été enregistrée mais pas encore validée.
3. **Vérification** par un administrateur, dans `Admin › Paiements` :
   - saisie manuelle de la commande Beacons (numéro, e-mail acheteur, montant, devise, date, état) ;
   - ou import assisté des commandes lues avec le connecteur officiel `list_store_orders`.
4. **Contrôles automatiques côté serveur** avant toute activation :
   - montant égal au prix en vigueur au moment de l’achat (19,99 €) et devise EUR, sinon « à examiner » ;
   - numéro de commande jamais traité (contrainte d’unicité en base : pas de double activation) ;
   - état de la commande « payée » ;
   - compte existant avec la même adresse e-mail, vérifiée par le lien de confirmation envoyé à l’inscription ; si l’adresse n’est pas vérifiée (par exemple tant qu’aucun service d’envoi d’e-mails n’est configuré), la commande passe en « à examiner » et un administrateur doit confirmer l’identité de l’acheteur, avec une note obligatoire inscrite au journal ;
   - le prix et la durée appliqués sont copiés dans le paiement (instantané), pour qu’un changement de tarif futur ne modifie jamais une transaction passée.
5. **Activation** : une période de 30 jours commence à `max(maintenant, fin de la période en cours)`. Un rachat avant l’expiration ajoute donc 30 jours à la suite. Chaque activation crée un événement d’abonnement et une entrée du journal d’audit.
6. **Expiration** : à la fin de la période, l’accès Premium est refusé côté serveur, même si la tâche planifiée d’expiration n’a pas encore tourné : chaque requête recalcule l’état à partir des périodes enregistrées. La tâche planifiée met ensuite l’état à jour et l’inscrit dans l’historique.
7. **Remboursement** : l’administrateur passe le paiement en « remboursé » ; la période liée est révoquée immédiatement et l’état devient « annulé ».
8. **Suspension** : en cas d’abus, l’administrateur suspend le compte ; aucune fonction Premium n’est accessible tant que la suspension dure.

## États d’abonnement

| État | Signification | Accès Premium |
| --- | --- | --- |
| Aucun | Compte gratuit, aucun achat enregistré | Non |
| En attente | Commande enregistrée, vérification non terminée | Non |
| Actif | Période de 30 jours en cours | Oui |
| Expiré | Période terminée, aucun rachat | Non |
| Annulé | Paiement remboursé, période révoquée | Non |
| Suspendu | Décision d’un administrateur | Non |

## Délai d’activation annoncé

Sans webhook, l’activation dépend d’une vérification. Le délai annoncé aux acheteurs doit correspondre à votre disponibilité réelle (par exemple « sous 24 heures ouvrées ») : à fixer par vous avant publication.

## Ce qui n’est jamais fait

- Activer un accès à partir d’un paramètre d’URL, d’une page de retour ou d’une déclaration de l’acheteur.
- Activer deux fois la même commande.
- Activer un compte dont l’adresse e-mail ne correspond pas à la commande sans examen humain.
