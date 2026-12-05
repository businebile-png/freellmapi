import Link from "next/link";
import { createRuleAction, deleteAlertAction, deleteRuleAction, markAlertReadAction, toggleRuleAction, updatePreferencesAction } from "@/app/app/actions";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { formatDateTime } from "@/lib/format";
import { getAccessContext } from "@/lib/session";
import { getPreferences, listAlerts, listRules } from "@/services/alerts";
import { listProducts } from "@/services/catalog";

export const metadata = { title: "Alertes" };

const RULE_LABELS: Record<string, string> = {
  score_above: "Score au-dessus d’un seuil",
  score_below: "Score en dessous d’un seuil",
  trend_change: "Changement de tendance",
  price_change: "Variation du dernier prix",
};

const KIND_LABELS: Record<string, string> = {
  score_above: "Score",
  score_below: "Score",
  trend_change: "Tendance",
  price_change: "Prix",
  new_data: "Données",
  billing: "Accès",
};

export default async function AlertsPage() {
  const { user, premium } = await getAccessContext("/app/alertes");
  const [alerts, rules, prefs, real, demo] = await Promise.all([
    listAlerts(user.id, { limit: 100 }),
    premium ? listRules(user.id) : Promise.resolve([]),
    premium ? getPreferences(user.id) : Promise.resolve(null),
    premium ? listProducts(user.id, { mode: "real", limit: 200, sort: "name" }) : Promise.resolve(null),
    premium ? listProducts(user.id, { mode: "demo", limit: 200, sort: "name" }) : Promise.resolve(null),
  ]);
  const unread = alerts.filter((a) => !a.readAt).length;

  return (
    <>
      <PageHeader
        title="Alertes"
        description="Les alertes s’affichent uniquement dans l’application. Aucun e-mail ni notification externe n’est envoyé pour les alertes produit."
        actions={
          unread > 0 ? (
            <form action={markAlertReadAction}>
              <SubmitButton variant="secondary" pendingLabel="…">
                Tout marquer comme lu
              </SubmitButton>
            </form>
          ) : null
        }
      />
      <div className="grid gap-4">
        <Card>
          <CardHeader title="Centre d’alertes" description={`${alerts.length} alerte(s), dont ${unread} non lue(s).`} />
          {alerts.length === 0 ? (
            <CardBody>
              <EmptyState title="Aucune alerte">
                {premium
                  ? "Créez une règle ci-dessous ou suivez un produit pour être prévenu des changements de score, de tendance ou de prix."
                  : "Vous recevrez ici les messages liés à votre accès, comme l’activation du Premium."}
              </EmptyState>
            </CardBody>
          ) : (
            <ul className="divide-y divide-rule">
              {alerts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
                  <div className="grid min-w-0 flex-1 gap-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge tone={a.readAt ? "neutral" : "accent"}>{KIND_LABELS[a.kind] ?? a.kind}</Badge>
                      <span className={`text-sm ${a.readAt ? "text-muted" : "font-medium text-text"}`}>{a.title}</span>
                    </p>
                    <p className="text-sm text-muted">{a.body}</p>
                    <p className="text-[13px] text-faint">
                      {formatDateTime(a.createdAt)}
                      {a.productSlug ? (
                        <>
                          {", "}
                          <Link href={`/app/produits/${a.productSlug}`} className="text-link hover:underline">
                            ouvrir la fiche
                          </Link>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    {!a.readAt ? (
                      <form action={markAlertReadAction}>
                        <input type="hidden" name="alertId" value={a.id} />
                        <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                          Marquer comme lue
                        </SubmitButton>
                      </form>
                    ) : null}
                    <form action={deleteAlertAction}>
                      <input type="hidden" name="alertId" value={a.id} />
                      <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                        Supprimer
                      </SubmitButton>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {premium && real && demo && prefs ? (
          <>
            <Card>
              <CardHeader title="Règles d’alerte" description="Les règles sont évaluées à chaque recalcul de score, après une saisie, un import ou une actualisation." />
              {rules.length ? (
                <TableWrap label="Règles d’alerte">
                  <thead>
                    <tr>
                      <Th>Règle</Th>
                      <Th>Produit</Th>
                      <Th className="text-right">Seuil</Th>
                      <Th>État</Th>
                      <Th className="text-right">Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.map((r) => (
                      <tr key={r.id}>
                        <Td>{RULE_LABELS[r.kind] ?? r.kind}</Td>
                        <Td>
                          {r.productSlug ? (
                            <Link href={`/app/produits/${r.productSlug}`} className="text-text hover:text-link">
                              {r.productName}
                            </Link>
                          ) : (
                            <span className="text-muted">Tous les produits suivis</span>
                          )}
                        </Td>
                        <Td className="tabular text-right">{r.threshold === null ? "Aucun" : r.kind === "price_change" ? `${r.threshold} %` : `${r.threshold} / 100`}</Td>
                        <Td>{r.enabled ? <Badge tone="positive">Active</Badge> : <Badge>En pause</Badge>}</Td>
                        <Td>
                          <div className="flex justify-end gap-1">
                            <form action={toggleRuleAction}>
                              <input type="hidden" name="ruleId" value={r.id} />
                              <input type="hidden" name="enabled" value={r.enabled ? "false" : "true"} />
                              <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                                {r.enabled ? "Mettre en pause" : "Réactiver"}
                              </SubmitButton>
                            </form>
                            <form action={deleteRuleAction}>
                              <input type="hidden" name="ruleId" value={r.id} />
                              <ConfirmSubmit confirmMessage="Supprimer cette règle ?">Supprimer</ConfirmSubmit>
                            </form>
                          </div>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              ) : (
                <CardBody>
                  <p className="text-sm text-muted">Aucune règle pour l’instant.</p>
                </CardBody>
              )}
              <div className="border-t border-rule px-5 py-4">
                <h3 className="mb-3 text-sm font-semibold text-text">Nouvelle règle</h3>
                <ActionForm action={createRuleAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
                  <Field label="Type" htmlFor="kind">
                    <Select id="kind" name="kind" required defaultValue="score_above">
                      {Object.entries(RULE_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Produit" htmlFor="productId" hint="Obligatoire pour la tendance et le prix.">
                    <Select id="productId" name="productId" defaultValue="">
                      <option value="">Tous les produits suivis</option>
                      {real.rows.length ? (
                        <optgroup label="Données réelles">
                          {real.rows.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                      {demo.rows.length ? (
                        <optgroup label="Démonstration">
                          {demo.rows.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                    </Select>
                  </Field>
                  <Field label="Seuil" htmlFor="threshold" hint="Score : valeur sur 100. Prix : variation minimale en %, vide pour toute variation.">
                    <Input id="threshold" name="threshold" inputMode="numeric" placeholder="Ex. 60" />
                  </Field>
                  <div className="flex items-end">
                    <SubmitButton>Créer la règle</SubmitButton>
                  </div>
                </ActionForm>
              </div>
            </Card>

            <Card>
              <CardHeader title="Préférences" description="Choisissez les alertes automatiques liées aux produits suivis et à vos règles." />
              <CardBody>
                <ActionForm action={updatePreferencesAction} className="grid gap-1">
                  <Checkbox name="score" label="Franchissement des seuils de score" defaultChecked={prefs.score} />
                  <Checkbox name="trend" label="Changement de tendance des produits suivis" defaultChecked={prefs.trend} />
                  <Checkbox name="price" label="Variation du dernier prix relevé" defaultChecked={prefs.price} />
                  <Checkbox name="newData" label="Nouvelles données sur les produits suivis" defaultChecked={prefs.newData} />
                  <p className="mt-2 text-[13px] text-faint">Les messages liés à votre accès (activation, expiration) sont toujours affichés.</p>
                  <div className="mt-3">
                    <SubmitButton variant="secondary">Enregistrer les préférences</SubmitButton>
                  </div>
                </ActionForm>
              </CardBody>
            </Card>
          </>
        ) : null}
      </div>
    </>
  );
}
