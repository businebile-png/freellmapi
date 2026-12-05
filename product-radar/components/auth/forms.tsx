"use client";

import Link from "next/link";
import { requestPasswordResetAction, resetPasswordAction, signInAction, signUpAction } from "@/app/(auth)/actions";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Checkbox, Field, Input } from "@/components/ui/form";

const invalid = (error?: string) => (error ? { "aria-invalid": true as const } : {});

export function SignInForm({ next }: { next: string }) {
  return (
    <ActionForm action={signInAction} className="grid gap-4">
      {(state) => (
        <>
          <input type="hidden" name="next" value={next} />
          <Field label="Adresse e-mail" htmlFor="email" error={state.fieldErrors?.email}>
            <Input id="email" name="email" type="email" required autoComplete="email" maxLength={254} {...invalid(state.fieldErrors?.email)} />
          </Field>
          <Field label="Mot de passe" htmlFor="password">
            <Input id="password" name="password" type="password" required autoComplete="current-password" maxLength={128} />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SubmitButton pendingLabel="Connexion…">Se connecter</SubmitButton>
            <Link href="/mot-de-passe-oublie" className="text-sm text-link hover:underline">
              Mot de passe oublié
            </Link>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function SignUpForm() {
  return (
    <ActionForm action={signUpAction} className="grid gap-4">
      {(state) => (
        <>
          <Field label="Nom" htmlFor="name" error={state.fieldErrors?.name}>
            <Input id="name" name="name" required minLength={2} maxLength={80} autoComplete="name" {...invalid(state.fieldErrors?.name)} />
          </Field>
          <Field label="Adresse e-mail" htmlFor="email" error={state.fieldErrors?.email} hint="Utilisez la même adresse que pour votre achat sur Beacons.">
            <Input id="email" name="email" type="email" required autoComplete="email" maxLength={254} {...invalid(state.fieldErrors?.email)} />
          </Field>
          <Field label="Mot de passe" htmlFor="password" error={state.fieldErrors?.password} hint="Au moins 10 caractères.">
            <Input id="password" name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" {...invalid(state.fieldErrors?.password)} />
          </Field>
          <Field label="Confirmation du mot de passe" htmlFor="confirm" error={state.fieldErrors?.confirm}>
            <Input id="confirm" name="confirm" type="password" required minLength={10} maxLength={128} autoComplete="new-password" {...invalid(state.fieldErrors?.confirm)} />
          </Field>
          <div className="grid gap-1">
            <Checkbox
              name="terms"
              required
              label={
                <>
                  J’accepte les{" "}
                  <Link href="/conditions" className="text-link underline" target="_blank">
                    conditions d’utilisation
                  </Link>{" "}
                  et la{" "}
                  <Link href="/confidentialite" className="text-link underline" target="_blank">
                    politique de confidentialité
                  </Link>
                  .
                </>
              }
            />
            {state.fieldErrors?.terms ? <p className="text-[13px] text-danger">{state.fieldErrors.terms}</p> : null}
          </div>
          <div>
            <SubmitButton pendingLabel="Création…">Créer mon compte</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function ForgotPasswordForm() {
  return (
    <ActionForm action={requestPasswordResetAction} className="grid gap-4" resetOnSuccess>
      {(state) => (
        <>
          <Field label="Adresse e-mail du compte" htmlFor="email" error={state.fieldErrors?.email}>
            <Input id="email" name="email" type="email" required autoComplete="email" maxLength={254} {...invalid(state.fieldErrors?.email)} />
          </Field>
          <div>
            <SubmitButton pendingLabel="Envoi…">Recevoir un lien</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  return (
    <ActionForm action={resetPasswordAction} className="grid gap-4">
      {(state) => (
        <>
          <input type="hidden" name="token" value={token} />
          <Field label="Nouveau mot de passe" htmlFor="password" error={state.fieldErrors?.password} hint="Au moins 10 caractères.">
            <Input id="password" name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" {...invalid(state.fieldErrors?.password)} />
          </Field>
          <Field label="Confirmation" htmlFor="confirm" error={state.fieldErrors?.confirm}>
            <Input id="confirm" name="confirm" type="password" required minLength={10} maxLength={128} autoComplete="new-password" {...invalid(state.fieldErrors?.confirm)} />
          </Field>
          <div>
            <SubmitButton pendingLabel="Enregistrement…">Enregistrer le mot de passe</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}
