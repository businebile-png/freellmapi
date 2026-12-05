"use server";

/**
 * Server actions of the administration space. Every action checks the role
 * on the server. Support staff can read and handle contact messages; every
 * action that changes money, access, roles or data is reserved to admins.
 */
import { refresh } from "next/cache";
import { z } from "zod";
import { USER_ROLES, type UserRole } from "@/database/schema";
import { field, failure, success, toActionError, type ActionResult } from "@/lib/action-result";
import { formatDate } from "@/lib/format";
import { requireRole, roleOf } from "@/lib/session";
import { importBeaconsOrders, setUserRole } from "@/services/admin";
import {
  markPaymentFailed,
  recordPayment,
  refundPayment,
  rejectPayment,
  setSuspension,
  tryActivatePayment,
  type ActivationOutcome,
  type RecordOutcome,
} from "@/services/billing/billing-service";
import { AccessError, type Actor } from "@/services/catalog";
import { deleteContactMessage, markContactHandled } from "@/services/contact";
import { purgeDemoData, seedDemoData } from "@/services/demo";
import { isJobKey, runJob } from "@/services/jobs";
import { REVIEW_REASON_LABELS } from "./labels";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function messageId(form: FormData): string {
  const id = field(form, "messageId");
  if (!UUID.test(id)) throw new AccessError("Message introuvable.");
  return id;
}

async function staffActor(): Promise<Actor> {
  const user = await requireRole(["admin", "support"]);
  return { id: user.id, role: roleOf(user) };
}

async function adminActor(): Promise<Actor> {
  const actor = await staffActor();
  if (actor.role !== "admin") throw new AccessError("Action réservée aux administrateurs.");
  return actor;
}

function activationMessage(activation: ActivationOutcome | null): string {
  if (!activation) return "Aucune activation (paiement non payé).";
  switch (activation.outcome) {
    case "activated":
      return activation.extended
        ? `30 jours ajoutés à la suite de la période en cours, jusqu’au ${formatDate(activation.endsAt)}.`
        : `Accès Premium ouvert jusqu’au ${formatDate(activation.endsAt)}.`;
    case "already_activated":
      return "Ce paiement a déjà ouvert une période d’accès.";
    case "awaiting_account":
      return "Aucun compte avec cette adresse : l’accès s’ouvrira à la création du compte et à la confirmation de l’adresse.";
    case "needs_review":
      return `À vérifier : ${REVIEW_REASON_LABELS[activation.reason] ?? activation.reason}.`;
    case "rejected":
      return "Ce paiement a été refusé auparavant.";
    case "refunded":
      return "Ce paiement est remboursé.";
    case "not_paid":
      return "Le paiement n’est pas au statut payé.";
  }
}

function recordMessage(outcome: RecordOutcome): string {
  if (outcome.duplicate) return "Cette commande est déjà enregistrée : rien n’a été modifié (hors remboursement constaté).";
  return `Commande enregistrée. ${activationMessage(outcome.activation)}`;
}

/* ----------------------------------------------------------------- users -- */

export async function setRoleAction(userId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    const role = field(form, "role") as UserRole;
    if (!(USER_ROLES as readonly string[]).includes(role)) return failure("Rôle inconnu.");
    if (userId === actor.id && role !== "admin") return failure("Vous ne pouvez pas retirer votre propre rôle d’administrateur.");
    await setUserRole(actor, userId, role);
    refresh();
    return success("Rôle mis à jour.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function setSuspensionAction(userId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    const suspended = field(form, "op") === "suspend";
    const reason = field(form, "reason");
    if (reason.length < 3 || reason.length > 500) return failure("Indiquez un motif (3 à 500 caractères).", { reason: "Motif requis." });
    await setSuspension(userId, { actor, suspended, reason });
    refresh();
    return success(suspended ? "Accès Premium suspendu. Le client garde son compte et ses données." : "Suspension levée.");
  } catch (error) {
    return toActionError(error);
  }
}

/* -------------------------------------------------------------- payments -- */

const manualPaymentSchema = z.object({
  provider: z.enum(["beacons", "manual"]),
  providerOrderId: z.string().trim().min(1, "Numéro de commande requis.").max(200),
  buyerEmail: z.email("Adresse e-mail invalide.").max(320),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,6}([.,]\d{1,2})?$/, "Montant invalide, par exemple 19,99."),
  currency: z.string().trim().length(3, "Devise sur 3 lettres, par exemple EUR."),
  status: z.enum(["pending", "paid", "failed", "refunded"]),
  purchasedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  verified: z.literal("on", { error: "Confirmez avoir vérifié la commande dans Beacons." }),
});

export async function recordManualPaymentAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    const data = manualPaymentSchema.parse({
      provider: field(form, "provider"),
      providerOrderId: field(form, "providerOrderId"),
      buyerEmail: field(form, "buyerEmail"),
      amount: field(form, "amount"),
      currency: field(form, "currency") || "EUR",
      status: field(form, "status"),
      purchasedAt: field(form, "purchasedAt"),
      verified: field(form, "verified") || undefined,
    });
    const purchasedAt = new Date(`${data.purchasedAt}T12:00:00Z`);
    if (purchasedAt.getTime() > Date.now() + 86_400_000) return failure("La date d’achat ne peut pas être dans le futur.", { purchasedAt: "Date future." });
    const amountCents = Math.round(Number(data.amount.replace(",", ".")) * 100);
    const outcome = await recordPayment(
      {
        provider: data.provider,
        providerOrderId: data.providerOrderId,
        buyerEmail: data.buyerEmail,
        amountCents,
        currency: data.currency,
        status: data.status,
        purchasedAt,
      },
      { actor, method: "admin_manual" },
    );
    refresh();
    return success(recordMessage(outcome));
  } catch (error) {
    return toActionError(error);
  }
}

export async function importOrdersAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    let raw = field(form, "json");
    const file = form.get("file");
    if (!raw && file instanceof File && file.size > 0) {
      if (file.size > 1_000_000) return failure("Fichier trop volumineux (1 Mo au maximum).");
      raw = (await file.text()).trim();
    }
    if (!raw) return failure("Collez le JSON des commandes ou choisissez un fichier.");
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      return failure("JSON invalide. Format attendu : { \"orders\": [ … ] }.");
    }
    const outcomes = await importBeaconsOrders(payload, actor);
    refresh();
    const created = outcomes.filter((o) => o.result && !o.result.duplicate).length;
    const activated = outcomes.filter((o) => o.result?.activation?.outcome === "activated").length;
    const review = outcomes.filter((o) => o.result?.activation?.outcome === "needs_review").length;
    const waiting = outcomes.filter((o) => o.result?.activation?.outcome === "awaiting_account").length;
    const duplicates = outcomes.filter((o) => o.result?.duplicate).length;
    const errors = outcomes.filter((o) => o.error);
    const parts = [
      `${outcomes.length} commande(s) lue(s)`,
      `${created} nouvelle(s)`,
      `${activated} accès ouvert(s)`,
      `${review} à vérifier`,
      `${waiting} en attente de compte`,
      `${duplicates} déjà connue(s)`,
    ];
    const summary = `${parts.join(", ")}.`;
    if (errors.length) return failure(`${summary} ${errors.length} erreur(s) : ${errors.slice(0, 3).map((e) => `${e.orderId} (${e.error})`).join(" ; ")}`);
    return success(summary);
  } catch (error) {
    return toActionError(error);
  }
}

export async function activatePaymentAction(paymentId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    const note = field(form, "identityNote");
    if (note && (note.length < 10 || note.length > 500)) {
      return failure("Décrivez la vérification d’identité en 10 à 500 caractères.", { identityNote: "10 caractères au minimum." });
    }
    const outcome = await tryActivatePayment(paymentId, { actor, identityConfirmationNote: note || undefined });
    refresh();
    return outcome.outcome === "activated" ? success(activationMessage(outcome)) : failure(activationMessage(outcome));
  } catch (error) {
    return toActionError(error);
  }
}

export async function refundPaymentAction(paymentId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    const note = field(form, "note");
    if (note.length < 3) return failure("Indiquez la référence ou le motif du remboursement.", { note: "Motif requis." });
    await refundPayment(paymentId, { actor, note: note.slice(0, 500) });
    refresh();
    return success("Remboursement enregistré. La période d’accès liée à ce paiement est annulée.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function rejectPaymentAction(paymentId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    const note = field(form, "note");
    if (note.length < 3) return failure("Indiquez le motif du refus.", { note: "Motif requis." });
    await rejectPayment(paymentId, { actor, note: note.slice(0, 500) });
    refresh();
    return success("Paiement refusé. Aucun accès n’a été ouvert.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function markPaymentFailedAction(paymentId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    await markPaymentFailed(paymentId, { actor, note: field(form, "note").slice(0, 500) || undefined });
    refresh();
    return success("Paiement marqué comme échoué.");
  } catch (error) {
    return toActionError(error);
  }
}

/* ------------------------------------------------------ jobs and sources -- */

export async function runJobAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    const job = field(form, "job");
    if (!isJobKey(job)) return failure("Automatisation inconnue.");
    const summary = await runJob(job, "admin", { actor });
    refresh();
    if (summary.status === "already_running") return failure("Cette automatisation est déjà en cours d’exécution.");
    if (summary.status === "failed") return failure(`Échec après ${summary.attempts} tentative(s) : ${summary.error ?? "erreur inconnue"}.`);
    return success(`Terminé en ${summary.attempts} tentative(s).`);
  } catch (error) {
    return toActionError(error);
  }
}

export async function seedDemoAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    void form;
    await seedDemoData(actor);
    refresh();
    return success("Jeu de démonstration rechargé. Les données réelles n’ont pas été touchées.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function purgeDemoAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    void form;
    const count = await purgeDemoData(actor);
    refresh();
    return success(`${count} produit(s) de démonstration supprimé(s). Les données réelles n’ont pas été touchées.`);
  } catch (error) {
    return toActionError(error);
  }
}

/* -------------------------------------------------------------- messages -- */

export async function markMessageHandledAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await staffActor();
    await markContactHandled(actor, messageId(form));
    refresh();
    return success("Message marqué comme traité.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteMessageAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await adminActor();
    await deleteContactMessage(actor, messageId(form));
    refresh();
    return success("Message supprimé.");
  } catch (error) {
    return toActionError(error);
  }
}
