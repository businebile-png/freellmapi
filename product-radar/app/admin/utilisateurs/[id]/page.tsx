import Link from "next/link";
import { notFound } from "next/navigation";
import { setRoleAction, setSuspensionAction } from "@/app/admin/actions";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, DefinitionList, Notice, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Field, Select, Textarea } from "@/components/ui/form";
import { SUBSCRIPTION_STATUS_LABELS } from "@/features/billing/entitlement";
import { formatCents, formatDate, formatDateTime } from "@/lib/format";
import { isAdmin, requireRole } from "@/lib/session";
import { getUserDetail } from "@/services/admin";
import {
  PAYMENT_STATUS_LABELS,
  REVIEW_STATUS_LABELS,
  ROLE_LABELS,
  SUBSCRIPTION_EVENT_LABELS,
  VERIFICATION_METHOD_LABELS,
  reviewReasonLabel,
} from "../../labels";

export const metadata = { title: "Compte utilisateur" };

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireRole(["admin", "support"]);
  const detail = await getUserDetail(decodeURIComponent(id).slice(0, 200));
  if (!detail) notFound();
  const { account, entitlement, subscription } = detail;
  const admin = isAdmin(viewer);
  const suspended = Boolean(subscription?.suspendedAt);

  return (
    <>
      <PageHeader title={account.name} description={account.email} actions={<Link href="/admin/utilisateurs" className="text-sm text-link hover:underline">Tous les comptes</Link>} />
      <div className="grid gap-4">
        {!admin ? <Notice title="Lecture seule">Les changements de rôle et les suspensions sont réservés aux administrateurs.</Notice> : null}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Compte" />
            <CardBody>
              <DefinitionList
                items={[
                  { term: "Adresse e-mail", detail: account.emailVerified ? <Badge tone="positive">Confirmée</Badge> : <Badge tone="warning">Non confirmée</Badge> },
                  { term: "Rôle", detail: ROLE_LABELS[account.role ?? "user"] ?? account.role },
                  { term: "Créé le", detail: formatDateTime(account.createdAt) },
                  { term: "Identifiant", detail: <code className="text-[13px] break-all">{account.id}</code> },
                ]}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Accès Premium" description="Recalculé depuis les périodes enregistrées." />
            <CardBody>
              <DefinitionList
                items={[
                  { term: "Statut", detail: SUBSCRIPTION_STATUS_LABELS[entitlement.status] },
                  { term: "Fin de l’accès", detail: entitlement.accessEndsAt ? formatDate(entitlement.accessEndsAt) : "Aucune période en cours" },
                  { term: "Suspension", detail: suspended ? `Depuis le ${formatDateTime(subscription?.suspendedAt)} : ${subscription?.suspendedReason ?? ""}` : "Aucune" },
                ]}
              />
            </CardBody>
          </Card>
        </div>

        {admin ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Rôle" description="Le support consulte et traite les messages ; l’administrateur a tous les droits." />
              <CardBody>
                <ActionForm action={setRoleAction.bind(null, account.id)} className="flex flex-wrap items-end gap-3">
                  <Field label="Nouveau rôle" htmlFor="role" className="min-w-48 flex-1">
                    <Select id="role" name="role" defaultValue={account.role ?? "user"}>
                      <option value="user">Client</option>
                      <option value="support">Support</option>
                      <option value="admin">Administrateur</option>
                    </Select>
                  </Field>
                  <SubmitButton variant="secondary">Changer le rôle</SubmitButton>
                </ActionForm>
              </CardBody>
            </Card>
            <Card>
              <CardHeader
                title={suspended ? "Lever la suspension" : "Suspendre l’accès Premium"}
                description="La suspension bloque le Premium sans supprimer le compte, les données ni les paiements. Elle est notée dans l’historique du client."
              />
              <CardBody>
                <ActionForm action={setSuspensionAction.bind(null, account.id)} className="grid gap-3">
                  <input type="hidden" name="op" value={suspended ? "unsuspend" : "suspend"} />
                  <Field label="Motif (visible dans le journal)" htmlFor="reason">
                    <Textarea id="reason" name="reason" required minLength={3} maxLength={500} rows={2} />
                  </Field>
                  <div>
                    <SubmitButton variant={suspended ? "secondary" : "danger"}>{suspended ? "Lever la suspension" : "Suspendre"}</SubmitButton>
                  </div>
                </ActionForm>
              </CardBody>
            </Card>
          </div>
        ) : null}

        <Card>
          <CardHeader title="Paiements" description="Les actions sur un paiement se font depuis la page Paiements." />
          {detail.payments.length === 0 ? (
            <CardBody><p className="text-sm text-muted">Aucun paiement rattaché à ce compte.</p></CardBody>
          ) : (
            <TableWrap label="Paiements du compte">
              <thead>
                <tr>
                  <Th>Commande</Th>
                  <Th>Montant</Th>
                  <Th>Paiement</Th>
                  <Th>Vérification</Th>
                  <Th>Acheté le</Th>
                </tr>
              </thead>
              <tbody>
                {detail.payments.map((p) => (
                  <tr key={p.id}>
                    <Td>
                      <Link href={`/admin/paiements?q=${encodeURIComponent(p.providerOrderId)}`} className="font-medium text-text hover:text-link">{p.providerOrderId}</Link>
                      <p className="text-[13px] text-faint">{p.provider === "beacons" ? "Beacons" : "Autre"}, {p.verificationMethod ? (VERIFICATION_METHOD_LABELS[p.verificationMethod] ?? p.verificationMethod) : "Méthode non renseignée"}</p>
                    </Td>
                    <Td className="tabular whitespace-nowrap">{formatCents(p.amountCents, p.currency)}</Td>
                    <Td>{PAYMENT_STATUS_LABELS[p.status] ?? p.status}</Td>
                    <Td>
                      {REVIEW_STATUS_LABELS[p.reviewStatus] ?? p.reviewStatus}
                      {p.reviewReason ? <p className="text-[13px] text-faint">{reviewReasonLabel(p.reviewReason)}</p> : null}
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{formatDate(p.purchasedAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>

        <Card>
          <CardHeader title="Périodes d’accès" />
          {detail.grants.length === 0 ? (
            <CardBody><p className="text-sm text-muted">Aucune période d’accès.</p></CardBody>
          ) : (
            <TableWrap label="Périodes d’accès">
              <thead>
                <tr>
                  <Th>Début</Th>
                  <Th>Fin</Th>
                  <Th>État</Th>
                </tr>
              </thead>
              <tbody>
                {detail.grants.map((g) => (
                  <tr key={g.id}>
                    <Td className="whitespace-nowrap">{formatDateTime(g.startsAt)}</Td>
                    <Td className="whitespace-nowrap">{formatDateTime(g.endsAt)}</Td>
                    <Td>{g.revokedAt ? <Badge tone="danger">Annulée le {formatDate(g.revokedAt)}{g.revokedReason === "refund" ? " (remboursement)" : ""}</Badge> : <Badge tone="positive">Valide</Badge>}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>

        <Card>
          <CardHeader title="Historique de l’accès" description="50 derniers événements." />
          {detail.events.length === 0 ? (
            <CardBody><p className="text-sm text-muted">Aucun événement.</p></CardBody>
          ) : (
            <TableWrap label="Historique de l’accès">
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Événement</Th>
                  <Th>Statut</Th>
                  <Th>Note</Th>
                </tr>
              </thead>
              <tbody>
                {detail.events.map((e) => (
                  <tr key={e.id}>
                    <Td className="whitespace-nowrap text-muted">{formatDateTime(e.createdAt)}</Td>
                    <Td>{SUBSCRIPTION_EVENT_LABELS[e.kind] ?? e.kind}</Td>
                    <Td className="text-muted">
                      {e.fromStatus ? SUBSCRIPTION_STATUS_LABELS[e.fromStatus] : "Aucun"} vers {e.toStatus ? SUBSCRIPTION_STATUS_LABELS[e.toStatus] : "Aucun"}
                    </Td>
                    <Td className="text-muted">{e.note ? reviewReasonLabel(e.note) : null}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>

        <Card>
          <CardHeader title="Journal d’audit du compte" description="Actions faites par ce compte ou le concernant (50 dernières)." />
          {detail.logs.length === 0 ? (
            <CardBody><p className="text-sm text-muted">Aucune entrée.</p></CardBody>
          ) : (
            <TableWrap label="Journal d’audit du compte">
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Action</Th>
                  <Th>Détails</Th>
                </tr>
              </thead>
              <tbody>
                {detail.logs.map((log) => (
                  <tr key={log.id}>
                    <Td className="whitespace-nowrap text-muted">{formatDateTime(log.createdAt)}</Td>
                    <Td><code className="text-[13px]">{log.action}</code></Td>
                    <Td className="max-w-md"><code className="text-[13px] break-all text-muted">{log.metadata ? JSON.stringify(log.metadata) : ""}</code></Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>
      </div>
    </>
  );
}
