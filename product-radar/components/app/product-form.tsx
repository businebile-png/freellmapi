"use client";

import { ActionForm, SubmitButton, type ActionResult } from "@/components/ui/client";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";

export type ProductFormDefaults = {
  name?: string;
  category?: string;
  description?: string | null;
  searchQuery?: string | null;
  wikipediaArticle?: string | null;
  riskFlags?: string[];
};

const RISKS: { value: string; label: string }[] = [
  { value: "regulated", label: "Produit réglementé (normes, certification)" },
  { value: "fragile", label: "Produit fragile (casse au transport)" },
  { value: "ip_sensitive", label: "Risque de propriété intellectuelle (marque, brevet)" },
  { value: "seasonal", label: "Vente saisonnière" },
  { value: "bulky", label: "Produit volumineux (coût logistique)" },
];

export function ProductForm({
  action,
  defaults = {},
  submitLabel,
  allowCatalog = false,
}: {
  action: (state: ActionResult, form: FormData) => Promise<ActionResult>;
  defaults?: ProductFormDefaults;
  submitLabel: string;
  allowCatalog?: boolean;
}) {
  return (
    <ActionForm action={action} className="grid gap-5">
      {(state) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom du produit" htmlFor="name" error={state.fieldErrors?.name}>
              <Input id="name" name="name" required minLength={2} maxLength={160} defaultValue={defaults.name} aria-invalid={Boolean(state.fieldErrors?.name)} />
            </Field>
            <Field label="Catégorie" htmlFor="category" error={state.fieldErrors?.category} hint="Par exemple Maison, Sport, Animaux.">
              <Input id="category" name="category" required minLength={2} maxLength={80} defaultValue={defaults.category} aria-invalid={Boolean(state.fieldErrors?.category)} />
            </Field>
          </div>
          <Field label="Description (facultative)" htmlFor="description" error={state.fieldErrors?.description}>
            <Textarea id="description" name="description" maxLength={2000} defaultValue={defaults.description ?? ""} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Requête de recherche (facultative)"
              htmlFor="searchQuery"
              error={state.fieldErrors?.searchQuery}
              hint="Utilisée par le connecteur eBay quand il est configuré."
            >
              <Input id="searchQuery" name="searchQuery" maxLength={200} defaultValue={defaults.searchQuery ?? ""} />
            </Field>
            <Field
              label="Article Wikipédia (facultatif)"
              htmlFor="wikipediaArticle"
              error={state.fieldErrors?.wikipediaArticle}
              hint="Format langue:Titre, par exemple fr:Gourde. Sert à mesurer l’intérêt public."
            >
              <Input
                id="wikipediaArticle"
                name="wikipediaArticle"
                maxLength={200}
                placeholder="fr:Titre de l’article"
                defaultValue={defaults.wikipediaArticle ?? ""}
                aria-invalid={Boolean(state.fieldErrors?.wikipediaArticle)}
              />
            </Field>
          </div>
          <fieldset className="grid gap-1">
            <legend className="mb-1 text-[13px] font-medium text-text">Points de vigilance</legend>
            <p className="mb-1 text-[13px] text-faint">Chaque point coché retire quelques points au critère Risques commerciaux.</p>
            <div className="grid gap-x-6 sm:grid-cols-2">
              {RISKS.map((risk) => (
                <Checkbox key={risk.value} name="riskFlags" value={risk.value} label={risk.label} defaultChecked={defaults.riskFlags?.includes(risk.value)} />
              ))}
            </div>
          </fieldset>
          {allowCatalog ? (
            <Checkbox name="catalog" label="Ajouter au catalogue partagé (visible par tous les abonnés, modifiable par les administrateurs)" />
          ) : null}
          <div>
            <SubmitButton>{submitLabel}</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}
