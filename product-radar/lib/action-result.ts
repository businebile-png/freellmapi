/**
 * Result returned by server actions bound to <ActionForm>. Errors are turned
 * into user-facing French messages; unexpected errors never leak details.
 */
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { BillingError } from "@/services/billing/billing-service";
import { AccessError, NotFoundError } from "@/services/catalog";
import { RateLimitError } from "@/services/rate-limit";

export type ActionResult = {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
};

export const INITIAL_ACTION_RESULT: ActionResult = { ok: true, message: "" };

export const success = (message: string): ActionResult => ({ ok: true, message });
export const failure = (message: string, fieldErrors?: Record<string, string>): ActionResult => ({ ok: false, message, fieldErrors });

const BILLING_MESSAGES: Record<string, string> = {
  payment_not_found: "Paiement introuvable.",
  payment_conflict: "Ce paiement existe déjà avec d’autres informations.",
};

export function toActionError(error: unknown): ActionResult {
  // Let Next.js redirects and not-found signals through.
  unstable_rethrow(error);
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".");
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return failure(error.issues[0]?.message ?? "Valeurs invalides.", fieldErrors);
  }
  if (error instanceof AccessError || error instanceof NotFoundError || error instanceof RateLimitError) return failure(error.message);
  if (error instanceof BillingError) return failure(BILLING_MESSAGES[error.message] ?? "Opération de paiement refusée.");
  if (error instanceof Error && /introuvable|refus|déjà|limite|n’est pas|ne se (comparent|mélangent)|Au moins|maximum/i.test(error.message)) {
    return failure(error.message);
  }
  console.error("[action] unexpected error", error);
  return failure("Une erreur inattendue est survenue. Réessayez ; si le problème continue, contactez le support.");
}

/** Reads a trimmed string field from a form. */
export function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export function optionalNumber(form: FormData, name: string): number | null {
  const raw = field(form, name).replace(/\s/g, "").replace(",", ".");
  if (raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : Number.NaN;
}
