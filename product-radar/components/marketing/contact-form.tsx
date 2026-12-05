"use client";

import Link from "next/link";
import { contactAction } from "@/app/(marketing)/contact/actions";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";

export function ContactForm({ defaultEmail = "", defaultName = "" }: { defaultEmail?: string; defaultName?: string }) {
  return (
    <ActionForm action={contactAction} resetOnSuccess className="grid gap-4">
      {(state) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom" htmlFor="name" error={state.fieldErrors?.name}>
              <Input id="name" name="name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={defaultName} />
            </Field>
            <Field label="Adresse e-mail" htmlFor="email" error={state.fieldErrors?.email}>
              <Input id="email" name="email" type="email" required maxLength={254} autoComplete="email" defaultValue={defaultEmail} />
            </Field>
          </div>
          <Field label="Sujet" htmlFor="subject" error={state.fieldErrors?.subject}>
            <Input id="subject" name="subject" required minLength={3} maxLength={160} />
          </Field>
          <Field label="Message" htmlFor="message" error={state.fieldErrors?.message} hint="Pour une question sur une commande, indiquez son numéro et l’adresse utilisée lors de l’achat.">
            <Textarea id="message" name="message" required minLength={10} maxLength={5000} className="min-h-40" />
          </Field>
          <div className="hidden" aria-hidden="true">
            <label htmlFor="website">Site web</label>
            <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
          </div>
          <Checkbox
            name="consent"
            required
            label={
              <>
                J’accepte que mon message et mon adresse soient conservés pour traiter ma demande (voir la{" "}
                <Link href="/confidentialite" className="text-link underline">
                  politique de confidentialité
                </Link>
                ).
              </>
            }
          />
          <div>
            <SubmitButton pendingLabel="Envoi…">Envoyer</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}
