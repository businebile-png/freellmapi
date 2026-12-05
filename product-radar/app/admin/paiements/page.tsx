import Link from "next/link";
import {
  activatePaymentAction,
  importOrdersAction,
  markPaymentFailedAction,
  refundPaymentAction,
  rejectPaymentAction,
} from "@/app/admin/actions";
import { ManualPaymentForm } from "@/components/admin/manual-payment-form";
import { Button } from "@/components/ui/button";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, EmptyState, Notice, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Field, Input, Label, Textarea } from "@/components/ui/form";
import { OFFER, OFFER_HEADLINE } from "@/config/offer";
import { formatCents, formatDate, isoDay } from "@/lib/format";
import { param, query, type SearchParams } from "@/lib/search-params";
import { isAdmin, requireRole } from "@/lib/session";
import { listPayments } from "@/services/admin";
import { PAYMENT_STATUS_LABELS, REVIEW_STATUS_LABELS, VERIFICATION_METHOD_LABELS, reviewReasonLabel } from "../labels";

export const metadata = { title: "Paiements" };

type PaymentRow = Awaited<ReturnType<typeof listPayments>>[number];

const FILTERS: { value: string; label: string }[] = [
  { value: "tous", label: "Tous" },
  { value: "a_verifier", label: "À vérifier" },
  { value: "activated", label: "Accès ouvert" },
  { value: "rejected", label: "Refusés" },
  { value: "none", label: "Sans action" },
];

const JSON_EXAMPLE = `{
  "orders": [
    {
      "orderId": "numéro de commande Beacons",
      "buyerEmail": "acheteur@example.com",
      "amountCents": ${OFFER.priceCents},
      "currency": "${OFFER.currency}",
      "status": "paid",
      "purchasedAt": "2026-12-05T10:00:00Z"
    }
  ]
}`;

function reviewTone(status: string): "positive" | "warning" | "danger" | "neutral" {
  if (status === "activated") return "positive";
  if (status === "needs_review" || status === "awaiting_account") return "warning";
  if (status === "rejected") return "danger";
  return "neutral";
}

/** Actions available for one payment, shown to administrators only. */
function PaymentActions({ p, scope }: { p: PaymentRow; scope: string }) {
  const activated = p.reviewStatus === "activated";
  const canActivate = p.status === "paid" && !activated && p.reviewStatus !== "rejected";
  const canReject = !activated && p.status !== "refunded" && p.reviewStatus !== "rejected";
  const canFail = !activated && (p.status === "pending" || p.status === "paid");
  const canRefund = p.status === "paid";
  if (!canActivate && !canReject && !canFail && !canRefund) return <span className="text-[13px] text-faint">Aucune action</span>;
  return (
    <details className="group">
      <summary className="inline-flex min-h-9 cursor-pointer items-center rounded-md border border-rule px-3 text-sm text-text hover:bg-raised">Traiter</summary>
      <div className="mt-3 grid w-80 max-w-full gap-4 text-left">
        {canActivate ? (
          <ActionForm action={activatePaymentAction.bind(null, p.id)} className="grid gap-2">
            {p.reviewReason === "email_unverified" ? (
              <Field
                label="Vérification d’identité"
                htmlFor={`${scope}-identity-${p.id}`}
                hint="Adresse du compte non confirmée. Décrivez comment vous avez vérifié que le compte appartient à l’acheteur (10 caractères au minimum)."
              >
                <Textarea id={`${scope}-identity-${p.id}`} name="identityNote" rows={2} minLength={10} maxLength={500} required />
              </Field>
            ) : null}
            <div>
              <SubmitButton size="sm" pendingLabel="Vérification…">Vérifier et ouvrir l’accès</SubmitButton>
            </div>
            <p className="text-[13px] text-faint">Le montant et la devise sont revérifiés : un paiement non conforme reste à vérifier.</p>
          </ActionForm>
        ) : null}
        {canRefund ? (
          <ActionForm action={refundPaymentAction.bind(null, p.id)} className="grid gap-2">
            <Field label="Remboursement fait dans Beacons" htmlFor={`${scope}-refund-${p.id}`} hint="Enregistre un remboursement déjà effectué chez Beacons ; ce bouton ne rembourse pas l’argent lui-même.">
              <Input id={`${scope}-refund-${p.id}`} name="note" required minLength={3} maxLength={500} placeholder="Référence ou motif" />
            </Field>
            <div>
              <SubmitButton size="sm" variant="danger" pendingLabel="Enregistrement…">Enregistrer le remboursement</SubmitButton>
            </div>
          </ActionForm>
        ) : null}
        {canReject ? (
          <ActionForm action={rejectPaymentAction.bind(null, p.id)} className="grid gap-2">
            <Field label="Refuser ce paiement" htmlFor={`${scope}-reject-${p.id}`}>
              <Input id={`${scope}-reject-${p.id}`} name="note" required minLength={3} maxLength={500} placeholder="Motif du refus" />
            </Field>
            <div>
              <SubmitButton size="sm" variant="secondary" pendingLabel="Enregistrement…">Refuser</SubmitButton>
            </div>
          </ActionForm>
        ) : null}
        {canFail ? (
          <ActionForm action={markPaymentFailedAction.bind(null, p.id)} className="grid gap-2">
            <input type="hidden" name="note" value="Paiement constaté comme échoué" />
            <div>
              <SubmitButton size="sm" variant="ghost" pendingLabel="Enregistrement…">Marquer comme échoué</SubmitButton>
            </div>
          </ActionForm>
        ) : null}
      </div>
    </details>
  );
}

function PaymentsTable({ rows, admin, label, scope }: { rows: PaymentRow[]; admin: boolean; label: string; scope: string }) {
  return (
    <TableWrap label={label}>
      <thead>
        <tr>
          <Th>Commande</Th>
          <Th>Acheteur</Th>
          <Th>Montant</Th>
          <Th>Paiement</Th>
          <Th>Vérification</Th>
          <Th>Fin d’accès</Th>
          {admin ? <Th>Actions</Th> : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id} className="align-top">
            <Td>
              <span className="font-medium text-text">{p.providerOrderId}</span>
              <p className="text-[13px] text-faint">
                {p.provider === "beacons" ? "Beacons" : "Autre"}, le {formatDate(p.purchasedAt)}
              </p>
              <p className="text-[13px] text-faint">{p.verificationMethod ? (VERIFICATION_METHOD_LABELS[p.verificationMethod] ?? p.verificationMethod) : ""}</p>
            </Td>
            <Td>
              {p.userId ? (
                <Link href={`/admin/utilisateurs/${p.userId}`} className="text-text hover:text-link">{p.buyerEmail}</Link>
              ) : (
                <span className="text-text">{p.buyerEmail}</span>
              )}
              <p className="text-[13px] text-faint">{p.userId ? (p.userEmailVerified ? "Compte, adresse confirmée" : "Compte, adresse non confirmée") : "Aucun compte"}</p>
            </Td>
            <Td className="tabular whitespace-nowrap">{formatCents(p.amountCents, p.currency)}</Td>
            <Td>{PAYMENT_STATUS_LABELS[p.status] ?? p.status}</Td>
            <Td>
              <Badge tone={reviewTone(p.reviewStatus)}>{REVIEW_STATUS_LABELS[p.reviewStatus] ?? p.reviewStatus}</Badge>
              {p.reviewReason ? <p className="mt-1 max-w-56 text-[13px] text-faint">{reviewReasonLabel(p.reviewReason)}</p> : null}
            </Td>
            <Td className="whitespace-nowrap text-muted">
              {p.grantEndsAt ? (p.grantRevokedAt ? `Annulée le ${formatDate(p.grantRevokedAt)}` : formatDate(p.grantEndsAt)) : "Aucune"}
            </Td>
            {admin ? (
              <Td>
                <PaymentActions p={p} scope={scope} />
              </Td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const viewer = await requireRole(["admin", "support"]);
  const admin = isAdmin(viewer);
  const filter = FILTERS.some((f) => f.value === param(sp, "revue")) ? param(sp, "revue") : "tous";
  const q = param(sp, "q").slice(0, 200);
  const review = filter === "a_verifier" ? "to_review" : filter === "tous" ? undefined : (filter as "activated" | "rejected" | "none");
  const [toReview, rows] = await Promise.all([listPayments({ review: "to_review" }), listPayments({ review, q: q || undefined })]);

  return (
    <>
      <PageHeader
        title="Paiements"
        description={`Offre : ${OFFER_HEADLINE}, paiement unique. Un accès ne s’ouvre que pour un paiement enregistré ici, payé au prix exact de l’offre.`}
      />
      <div className="grid gap-4">
        <Notice title="Comment les ventes arrivent ici">
          Beacons ne fournit pas de webhook de vente. Chaque commande est vérifiée dans le tableau de bord Beacons (ou lue avec le connecteur Beacons officiel), puis
          enregistrée ici à la main ou par import. Une page de confirmation vue par l’acheteur ne suffit jamais à ouvrir un accès.
        </Notice>
        {!admin ? <Notice title="Lecture seule">Les actions sur les paiements sont réservées aux administrateurs.</Notice> : null}

        <Card>
          <CardHeader title="À vérifier" description="Paiements payés en attente d’un compte, d’une confirmation d’adresse ou d’une vérification (montant, devise)." />
          {toReview.length === 0 ? (
            <CardBody>
              <p className="text-sm text-muted">Aucun paiement à vérifier.</p>
            </CardBody>
          ) : (
            <PaymentsTable rows={toReview} admin={admin} label="Paiements à vérifier" scope="revue" />
          )}
        </Card>

        {admin ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Enregistrer une commande vérifiée" description="Recopiez la commande telle qu’elle apparaît dans Beacons. Une commande enregistrée n’est plus modifiable." />
              <CardBody>
                <ManualPaymentForm currency={OFFER.currency} today={isoDay(new Date())} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Importer des commandes" description="Liste de commandes au format JSON (500 au maximum), par exemple lue avec le connecteur Beacons." />
              <CardBody>
                <ActionForm action={importOrdersAction} className="grid gap-4">
                  <Field label="JSON des commandes" htmlFor="json" hint="Montants en centimes. Les commandes déjà connues sont ignorées, sauf un remboursement constaté.">
                    <Textarea id="json" name="json" rows={8} className="font-mono text-[13px]" placeholder={JSON_EXAMPLE} />
                  </Field>
                  <div className="grid gap-1.5">
                    <Label htmlFor="file">Ou un fichier .json</Label>
                    <Input id="file" name="file" type="file" accept="application/json,.json" />
                  </div>
                  <div>
                    <SubmitButton pendingLabel="Import…">Importer</SubmitButton>
                  </div>
                </ActionForm>
              </CardBody>
            </Card>
          </div>
        ) : null}

        <Card>
          <CardHeader title="Tous les paiements" description="200 plus récents pour le filtre choisi." />
          <CardBody className="grid gap-3 border-b border-rule">
            <nav aria-label="Filtrer par vérification" className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <Link
                  key={f.value}
                  href={`/admin/paiements${query({ revue: f.value === "tous" ? "" : f.value, q })}`}
                  aria-current={filter === f.value ? "page" : undefined}
                  className="inline-flex min-h-9 items-center rounded-md border border-rule px-3 text-sm text-muted hover:bg-raised hover:text-text aria-[current=page]:border-accent aria-[current=page]:text-text"
                >
                  {f.label}
                </Link>
              ))}
            </nav>
            <form method="get" className="flex flex-wrap items-end gap-3">
              {filter !== "tous" ? <input type="hidden" name="revue" value={filter} /> : null}
              <div className="grid min-w-64 flex-1 gap-1.5">
                <Label htmlFor="q">Rechercher par adresse ou numéro de commande</Label>
                <Input id="q" name="q" type="search" defaultValue={q} maxLength={200} />
              </div>
              <Button type="submit" variant="secondary">Rechercher</Button>
            </form>
          </CardBody>
          {rows.length === 0 ? (
            <CardBody>
              <EmptyState title="Aucun paiement">{q ? "Aucun paiement ne correspond à cette recherche." : "Aucun paiement enregistré pour ce filtre."}</EmptyState>
            </CardBody>
          ) : (
            <PaymentsTable rows={rows} admin={admin} label="Tous les paiements" scope="tous" />
          )}
        </Card>
      </div>
    </>
  );
}
