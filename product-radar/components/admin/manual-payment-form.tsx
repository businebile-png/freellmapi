"use client";

import { recordManualPaymentAction } from "@/app/admin/actions";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";

/** Manual entry of an order already checked in the Beacons dashboard. */
export function ManualPaymentForm({ currency, today }: { currency: string; today: string }) {
  return (
    <ActionForm action={recordManualPaymentAction} resetOnSuccess className="grid gap-4">
      {(state) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Plateforme" htmlFor="provider">
              <Select id="provider" name="provider" defaultValue="beacons">
                <option value="beacons">Beacons</option>
                <option value="manual">Autre (virement, cas particulier)</option>
              </Select>
            </Field>
            <Field label="Numéro de commande" htmlFor="providerOrderId" error={state.fieldErrors?.providerOrderId}>
              <Input id="providerOrderId" name="providerOrderId" required maxLength={200} aria-invalid={Boolean(state.fieldErrors?.providerOrderId)} />
            </Field>
          </div>
          <Field label="Adresse e-mail de l’acheteur" htmlFor="buyerEmail" error={state.fieldErrors?.buyerEmail}>
            <Input id="buyerEmail" name="buyerEmail" type="email" required maxLength={320} autoComplete="off" aria-invalid={Boolean(state.fieldErrors?.buyerEmail)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Montant payé" htmlFor="amount" error={state.fieldErrors?.amount} hint="Tel qu’affiché dans Beacons.">
              <Input id="amount" name="amount" required inputMode="decimal" placeholder="19,99" aria-invalid={Boolean(state.fieldErrors?.amount)} />
            </Field>
            <Field label="Devise" htmlFor="currency" error={state.fieldErrors?.currency}>
              <Input id="currency" name="currency" required minLength={3} maxLength={3} defaultValue={currency} aria-invalid={Boolean(state.fieldErrors?.currency)} />
            </Field>
            <Field label="Statut" htmlFor="status">
              <Select id="status" name="status" defaultValue="paid">
                <option value="paid">Payé</option>
                <option value="pending">En attente</option>
                <option value="failed">Échoué</option>
                <option value="refunded">Remboursé</option>
              </Select>
            </Field>
          </div>
          <Field label="Date d’achat" htmlFor="purchasedAt" error={state.fieldErrors?.purchasedAt}>
            <Input id="purchasedAt" name="purchasedAt" type="date" required max={today} aria-invalid={Boolean(state.fieldErrors?.purchasedAt)} />
          </Field>
          <Checkbox name="verified" required label="J’ai vérifié cette commande dans le tableau de bord Beacons ou chez le prestataire de paiement." />
          <div>
            <SubmitButton>Enregistrer la commande</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}
