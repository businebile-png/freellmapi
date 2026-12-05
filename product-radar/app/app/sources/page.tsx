import { createSourceAction, deleteSourceAction, importCsvAction } from "@/app/app/actions";
import { PremiumNotice } from "@/components/app/access";
import { ButtonLink } from "@/components/ui/button";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, Notice, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { formatDateTime } from "@/lib/format";
import { getAccessContext, isAdmin } from "@/lib/session";
import { listSources } from "@/services/catalog";
import { connectorStatuses } from "@/services/connectors";
import { CSV_TEMPLATES, IMPORT_KIND_LABELS, listImportJobs, type ImportKind } from "@/services/imports";

export const metadata = { title: "Sources et imports" };

const KIND_LABELS: Record<string, string> = { api: "API autorisée", csv: "Fichier CSV", manual: "Saisie manuelle", public: "Donnée publique", demo: "Démonstration" };
const STATUS_LABELS: Record<string, string> = { succeeded: "Réussi", partial: "Partiel", failed: "Refusé" };

export default async function SourcesPage() {
  const { user, premium } = await getAccessContext("/app/sources");
  if (!premium) {
    return (
      <>
        <PageHeader title="Sources et imports" />
        <PremiumNotice feature="L’import de données" />
      </>
    );
  }
  const admin = isAdmin(user);
  const [sources, jobs, connectors] = await Promise.all([listSources(user.id, "real"), listImportJobs(user.id, 20), connectorStatuses()]);
  const ownSources = sources.filter((s) => s.connector === null && (s.ownerId === user.id || (admin && s.ownerId === null)));

  return (
    <>
      <PageHeader
        title="Sources et imports"
        description="Trois façons d’alimenter PRODUCT RADAR : vos fichiers CSV, vos saisies et les API officielles autorisées. Chaque donnée garde sa source, sa date et ses conditions d’utilisation."
      />
      <div className="grid gap-4">
        <Card>
          <CardHeader title="Importer un fichier CSV" description="Séparateur point-virgule ou virgule, 1 Mo et 5 000 lignes au maximum. Les lignes invalides sont rejetées une par une, avec leur motif." />
          <CardBody className="grid gap-5">
            <ActionForm action={importCsvAction} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
              <Field label="Contenu du fichier" htmlFor="kind">
                <Select id="kind" name="kind" required defaultValue="products">
                  {(Object.keys(IMPORT_KIND_LABELS) as ImportKind[]).map((k) => (
                    <option key={k} value={k}>
                      {IMPORT_KIND_LABELS[k]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Source des données" htmlFor="sourceId" hint="Obligatoire pour les relevés et les offres.">
                <Select id="sourceId" name="sourceId" defaultValue="">
                  <option value="">Choisir une source</option>
                  {ownSources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Fichier" htmlFor="file">
                <Input id="file" name="file" type="file" accept=".csv,.txt,text/csv" required className="py-1.5" />
              </Field>
              <div className="flex items-end">
                <SubmitButton pendingLabel="Import en cours…">Importer</SubmitButton>
              </div>
              {admin ? <Checkbox name="catalog" label="Produits : ajouter au catalogue partagé" className="sm:col-span-2" /> : null}
            </ActionForm>
            <div className="grid gap-2">
              <p className="text-sm font-medium text-text">Modèles à télécharger</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(CSV_TEMPLATES) as ImportKind[]).map((k) => (
                  <ButtonLink key={k} href={`/api/modeles/${k}`} variant="secondary" size="sm" prefetch={false}>
                    Modèle {IMPORT_KIND_LABELS[k].toLowerCase()}
                  </ButtonLink>
                ))}
              </div>
              <p className="text-[13px] text-faint">
                Indicateurs acceptés : interet_recherche, indice_demande, consultations_wikipedia, volume_presse, prix, nombre_avis, note, nombre_vendeurs, nombre_annonces. Risques : reglemente, fragile, propriete_intellectuelle, saisonnier, volumineux. Dates au format AAAA-MM-JJ ou JJ/MM/AAAA, jamais dans le futur.
              </p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Historique des imports" description="Les 20 derniers imports, avec le détail des lignes rejetées." />
          {jobs.length === 0 ? (
            <CardBody>
              <p className="text-sm text-muted">Aucun import pour l’instant.</p>
            </CardBody>
          ) : (
            <TableWrap label="Historique des imports">
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Fichier</Th>
                  <Th>Contenu</Th>
                  <Th>Résultat</Th>
                  <Th>Lignes rejetées</Th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <Td className="whitespace-nowrap text-muted">{formatDateTime(j.createdAt)}</Td>
                    <Td className="max-w-48 truncate">{j.fileName ?? "Sans nom"}</Td>
                    <Td>{IMPORT_KIND_LABELS[j.kind as ImportKind] ?? j.kind}</Td>
                    <Td>
                      <Badge tone={j.status === "succeeded" ? "positive" : j.status === "partial" ? "warning" : "danger"}>{STATUS_LABELS[j.status]}</Badge>
                      <span className="tabular ml-2 text-[13px] text-muted">
                        {j.rowsImported} / {j.rowsTotal}
                      </span>
                    </Td>
                    <Td>
                      {j.errors.length ? (
                        <details>
                          <summary className="cursor-pointer text-[13px] text-link">{j.rowsRejected} ligne(s)</summary>
                          <ul className="mt-1 grid max-h-48 gap-0.5 overflow-y-auto text-[13px] text-muted">
                            {j.errors.map((e, i) => (
                              <li key={`${e.row}-${i}`}>
                                Ligne {e.row} : {e.message}
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : (
                        <span className="text-faint">Aucune</span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>

        <Card>
          <CardHeader title="Vos sources" description="Déclarez d’où viennent vos relevés : nom, adresse, conditions d’utilisation et fiabilité de 1 à 5." />
          {sources.length ? (
            <TableWrap label="Sources">
              <thead>
                <tr>
                  <Th>Source</Th>
                  <Th>Type</Th>
                  <Th className="text-right">Fiabilité</Th>
                  <Th>Dernière collecte</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {sources.map((s) => {
                  const removable = s.connector === null && (s.ownerId === user.id || (admin && s.ownerId === null));
                  return (
                    <tr key={s.id}>
                      <Td className="min-w-48">
                        <span className="font-medium text-text">{s.name}</span>
                        {s.ownerId === null ? <span className="ml-2 text-[13px] text-faint">catalogue partagé</span> : null}
                        <p className="flex flex-wrap gap-x-3 text-[13px]">
                          {s.url ? (
                            <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-link hover:underline">
                              Site
                            </a>
                          ) : null}
                          {s.termsUrl ? (
                            <a href={s.termsUrl} target="_blank" rel="noopener noreferrer" className="text-link hover:underline">
                              Conditions d’utilisation
                            </a>
                          ) : null}
                        </p>
                        {s.termsNotes ? <p className="max-w-md text-[13px] text-faint">{s.termsNotes}</p> : null}
                      </Td>
                      <Td>{KIND_LABELS[s.kind] ?? s.kind}</Td>
                      <Td className="tabular text-right">{s.reliability} / 5</Td>
                      <Td className="whitespace-nowrap text-muted">
                        {formatDateTime(s.lastCollectedAt ?? s.lastRefreshedAt)}
                        {s.lastStatus === "error" ? <p className="max-w-56 text-[13px] whitespace-normal text-danger">{s.lastError}</p> : null}
                      </Td>
                      <Td className="text-right">
                        {removable ? (
                          <ActionForm action={deleteSourceAction}>
                            <input type="hidden" name="sourceId" value={s.id} />
                            <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                              Supprimer
                            </SubmitButton>
                          </ActionForm>
                        ) : null}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>
          ) : (
            <CardBody>
              <p className="text-sm text-muted">Aucune source déclarée. La source Saisie manuelle est créée automatiquement au premier relevé saisi.</p>
            </CardBody>
          )}
          <div className="border-t border-rule px-5 py-4">
            <h3 className="mb-3 text-sm font-semibold text-text">Déclarer une source</h3>
            <ActionForm action={createSourceAction} resetOnSuccess className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Nom" htmlFor="source-name">
                <Input id="source-name" name="name" required minLength={2} maxLength={120} placeholder="Ex. Relevés boutique" />
              </Field>
              <Field label="Type" htmlFor="source-kind">
                <Select id="source-kind" name="kind" defaultValue="csv">
                  <option value="csv">Fichier CSV</option>
                  <option value="manual">Saisie manuelle</option>
                  <option value="api">API autorisée</option>
                  <option value="public">Donnée publique</option>
                </Select>
              </Field>
              <Field label="Adresse (facultative)" htmlFor="source-url">
                <Input id="source-url" name="url" type="url" maxLength={500} placeholder="https://" />
              </Field>
              <Field label="Fiabilité" htmlFor="source-reliability" hint="5 : source officielle de première main.">
                <Select id="source-reliability" name="reliability" defaultValue="3">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} sur 5
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Conditions d’utilisation (adresse)" htmlFor="source-terms" className="sm:col-span-2">
                <Input id="source-terms" name="termsUrl" type="url" maxLength={500} placeholder="https://" />
              </Field>
              <Field label="Remarques sur les conditions" htmlFor="source-notes" className="sm:col-span-2">
                <Textarea id="source-notes" name="termsNotes" maxLength={1000} className="min-h-9" />
              </Field>
              {admin ? <Checkbox name="catalog" label="Source du catalogue partagé" /> : null}
              <div className="flex items-end">
                <SubmitButton>Ajouter la source</SubmitButton>
              </div>
            </ActionForm>
          </div>
        </Card>

        <Card>
          <CardHeader title="Connecteurs officiels" description="Appels aux API publiques ou sous licence, avec cache et limites. Les produits du catalogue sont actualisés chaque jour par l’automatisation." />
          <CardBody className="grid gap-4">
            {connectors.map((c) => (
              <div key={c.key} className="grid gap-1 border-b border-rule pb-4 last:border-b-0 last:pb-0">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-text">{c.label}</span>
                  {c.missingConfiguration ? <Badge tone="warning">Non configuré</Badge> : <Badge tone="positive">Disponible</Badge>}
                  {c.source?.lastStatus === "error" ? <Badge tone="danger">Dernier appel en erreur</Badge> : null}
                </p>
                <p className="text-sm text-muted">{c.description}</p>
                <p className="text-[13px] text-faint">
                  Champ utilisé : {c.productField}. Dernière actualisation : {formatDateTime(c.source?.lastRefreshedAt)}.
                  {c.missingConfiguration ? ` ${c.missingConfiguration}` : ""}
                </p>
                {c.source?.lastStatus === "error" && c.source.lastError ? <p className="text-[13px] text-danger">{c.source.lastError}</p> : null}
                <a href={c.termsUrl} target="_blank" rel="noopener noreferrer" className="text-[13px] text-link hover:underline">
                  Conditions d’utilisation de l’API
                </a>
              </div>
            ))}
            <Notice>Aucun site n’est collecté sans API ni autorisation. Pour d’autres sources, exportez vos données en CSV et importez-les ci-dessus.</Notice>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
