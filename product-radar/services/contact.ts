/**
 * Contact form. Messages are stored for the support team; when SMTP and
 * SUPPORT_EMAIL are configured, the support address also receives a copy.
 */
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/database/client";
import { contactMessages } from "@/database/schema";
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mailer";
import { audit } from "@/services/audit";
import type { Actor } from "@/services/catalog";
import { enforceRateLimit } from "@/services/rate-limit";

export const contactInputSchema = z.object({
  name: z.string().trim().min(2, "Indiquez votre nom.").max(120, "Nom trop long."),
  email: z.email("Adresse e-mail invalide.").max(254),
  subject: z.string().trim().min(3, "Objet trop court.").max(160, "Objet trop long."),
  message: z.string().trim().min(10, "Message trop court (10 caractères au minimum).").max(5000, "Message trop long (5 000 caractères au maximum)."),
  /** Hidden field: humans leave it empty. */
  website: z.string().max(0).optional(),
});

export async function submitContactMessage(input: z.input<typeof contactInputSchema>, clientKey: string) {
  const data = contactInputSchema.parse(input);
  await enforceRateLimit(`contact:${clientKey}`, 5, 3600, "Trop de messages envoyés depuis cette connexion. Réessayez dans une heure.");
  const [row] = await db
    .insert(contactMessages)
    .values({ name: data.name, email: data.email.toLowerCase(), subject: data.subject, message: data.message })
    .returning({ id: contactMessages.id });
  const support = env().SUPPORT_EMAIL;
  if (support) {
    await sendMail({
      to: support,
      subject: `[Contact] ${data.subject}`,
      text: `Message de ${data.name} <${data.email}>\n\n${data.message}\n\nRéférence : ${row.id}`,
    }).catch((error) => console.error("[contact] copy to support failed", error instanceof Error ? error.message : error));
  }
  return row.id;
}

export async function listContactMessages(status?: "new" | "handled") {
  const query = db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt)).limit(200);
  return status ? query.where(eq(contactMessages.status, status)) : query;
}

export async function markContactHandled(actor: Actor, id: string) {
  await db.update(contactMessages).set({ status: "handled", handledAt: new Date(), handledBy: actor.id }).where(eq(contactMessages.id, id));
  await audit(actor, "contact.handled", { type: "contact_message", id });
}

/** Deletion on request (personal data). */
export async function deleteContactMessage(actor: Actor, id: string) {
  await db.delete(contactMessages).where(eq(contactMessages.id, id));
  await audit(actor, "contact.deleted", { type: "contact_message", id });
}
