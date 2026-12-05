/** French labels shared by the administration pages. */
export const PAYMENT_STATUS_LABELS: Record<string, string> = { pending: "En attente", paid: "Payé", failed: "Échoué", refunded: "Remboursé" };

export const REVIEW_STATUS_LABELS: Record<string, string> = {
  none: "Aucune action",
  awaiting_account: "En attente du compte",
  needs_review: "À vérifier",
  activated: "Accès ouvert",
  rejected: "Refusé",
};

export const REVIEW_REASON_LABELS: Record<string, string> = {
  amount_mismatch: "Montant différent du prix de l’offre",
  currency_mismatch: "Devise différente de celle de l’offre",
  email_unverified: "Adresse e-mail du compte non confirmée",
};

export function reviewReasonLabel(reason: string | null): string {
  if (!reason) return "";
  if (reason.startsWith("identity_confirmed:")) return `Identité confirmée : ${reason.slice("identity_confirmed:".length).trim()}`;
  return REVIEW_REASON_LABELS[reason] ?? reason;
}

export const ROLE_LABELS: Record<string, string> = { user: "Client", support: "Support", admin: "Administrateur" };

export const VERIFICATION_METHOD_LABELS: Record<string, string> = {
  admin_manual: "Saisie par l’équipe",
  connector_import: "Import de commandes Beacons",
};

export const JOB_STATUS_LABELS: Record<string, string> = { running: "En cours", succeeded: "Réussi", failed: "Échoué" };

export const SUBSCRIPTION_EVENT_LABELS: Record<string, string> = {
  payment_recorded: "Paiement enregistré",
  payment_failed: "Paiement échoué",
  payment_needs_review: "Paiement à vérifier",
  payment_rejected: "Paiement refusé",
  activated: "Accès ouvert",
  extended: "Accès prolongé de 30 jours",
  refunded: "Paiement remboursé, accès retiré",
  suspended: "Accès suspendu",
  unsuspended: "Suspension levée",
  expired: "Accès expiré",
  status_changed: "Statut mis à jour",
};
