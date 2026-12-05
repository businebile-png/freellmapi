"use server";

import { headers } from "next/headers";
import { failure, field, success, toActionError, type ActionResult } from "@/lib/action-result";
import { clientAddress } from "@/services/rate-limit";
import { submitContactMessage } from "@/services/contact";

export async function contactAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const input = {
      name: field(form, "name"),
      email: field(form, "email"),
      subject: field(form, "subject"),
      message: field(form, "message"),
      website: field(form, "website"),
    };
    // Honeypot filled: answer as if sent, store nothing.
    if (input.website) return success("Message envoyé. Nous vous répondrons par e-mail.");
    if (form.get("consent") !== "on") return failure("Acceptez le traitement de votre message pour l’envoyer.", { consent: "Accord requis." });
    await submitContactMessage(input, clientAddress(await headers()));
    return success("Message envoyé. Nous vous répondrons par e-mail.");
  } catch (error) {
    return toActionError(error);
  }
}
