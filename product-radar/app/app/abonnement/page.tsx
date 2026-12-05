import Link from "next/link";
import { resendVerificationAction } from "@/app/(auth)/actions";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, DefinitionList, Notice, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { buttonClasses } from "@/components/ui/button";
import { OFFER, OFFER_EXPIRY_NOTICE, OFFER_HEADLINE, OFFER_PAYMENT_NOTICE, formatPrice } from "@/config/offer";
import { ACCESS_CONDITIONS } from "@/content/offer-copy";
import { SUBSCRIPTION_STATUS_LABELS } from "@/features/billing/entitlement";
import { activationDelayText, purchaseUrl } from "@/lib/env";
import { formatDate, formatDateTime } from "@/lib/format";
import { param, type SearchParams } from "@/lib/search-params";
import { getAccessContext } from "@/lib/session";
import { accountBillingView } from "@/services/billing/billing-service";

export const metadata = { title: "Abonnement" };

const PAYMENT_STATUS: Record<string, string> = { pending: "En attente", paid: "Payé", failed: "Échoué", refunded: "Remboursé" };
const REVIEW_STATUS: Record<string, string> = {
  activated: "Accès ouvert",
  needs_review: "Vérification en cours",
  awaiting_account: "En attente de compte",
  rejected: "Refusé",
  none: "Aucune action",
};
const EVENT_LABELS: Record<string, string> = {
  payment_recorded: "Paiement enregistré",
  payment_failed: "Paiement échoué",
  payment_needs_review: "Paiement à vérifier",
  payment_rejected: "Paiement refusé",
  activated: "Accès ouvert",
  extended: "Accès prolongé de 30 jours",
  refunded: "Paiement remboursé, accès retiré",
  suspended: "Accès suspendu",
  unsuspended: "Suspension levée",
  expired: "Accès expiré",
  status_changed: "Statut mis à jour",
};

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { user, staff, entitlement } = await getAccessContext("/app/abonnement");
  const billing = await accountBillingView(user.id);
  const buyUrl = purchaseUrl();
  const status = entitlement?.status ?? "none";
  const active = entitlement?.premium ?? false;

  return (
    <>
      <PageHeader title="Abonnement" description={`${OFFER.name} : ${OFFER_HEADLINE}. ${OFFER_PAYMENT_NOTICE}.`} />
      <div className="grid gap-4">
        {param(sp, "acces") === "premium" && !active && !staff ? (
          <Notice tone="warning" title="Fonction réservée à l’accès Premium">
            La page demandée nécessite un accès Premium actif. Vous pouvez continuer à explorer les données de démonstration.
          </Notice>
        ) : null}

        <Card>
          <CardHeader
            title="État de votre accès"
            actions={staff ? <Badge tone="accent">Équipe</Badge> : <Badge tone={active ? "positive" : status === "suspended" ? "danger" : "neutral"}>{SUBSCRIPTION_STATUS_LABELS[status]}</Badge>}
          />
          <CardBody className="grid gap-4">
            {staff ? (
              <p className="text-sm text-muted">Votre rôle donne accès à toutes les fonctions pour le support. Aucun paiement n’est nécessaire.</p>
            ) : (
              <DefinitionList
                items={[
                  { term: "Statut", detail: SUBSCRIPTION_STATUS_LABELS[status] },
                  { term: "Période en cours", detail: entitlement?.currentPeriodStart ? `Du ${formatDate(entitlement.currentPeriodStart)} au ${formatDate(entitlement.currentPeriodEnd)}` : "Aucune" },
                  { term: "Fin de l’accès", detail: entitlement?.accessEndsAt ? formatDate(entitlement.accessEndsAt) : "Aucun accès en cours" },
                  { term: "Jours restants", detail: active && entitlement?.daysRemaining !== null ? `${entitlement?.daysRemaining} jour(s)` : "Aucun" },
                  { term: "Renouvellement", detail: "Aucun renouvellement automatique : l’accès s’arrête seul à la date de fin." },
                ]}
              />
            )}
            {status === "pending" ? (
              <Notice title="Paiement en cours de vérification">Un paiement est rattaché à votre compte et attend une vérification. L’accès s’ouvrira {activationDelayText()}.</Notice>
            ) : null}
            {status === "suspended" ? (
              <Notice tone="danger" title="Accès suspendu">
                Votre accès est suspendu. <Link href="/contact" className="text-link underline">Contactez le support</Link> pour en connaître la raison.
              </Notice>
            ) : null}
            {!user.emailVerified ? (
              <Notice tone="warning" title="Confirmez votre adresse e-mail">
                <ActionForm action={resendVerificationAction}>
                  <p>Un achat fait avec {user.email} ne peut être rattaché automatiquement qu’à une adresse confirmée.</p>
                  <div className="mt-3">
                    <SubmitButton variant="secondary" size="sm" pendingLabel="Envoi…">
                      Renvoyer le lien de confirmation
                    </SubmitButton>
                  </div>
                </ActionForm>
              </Notice>
            ) : null}
          </CardBody>
        </Card>

        {!staff ? (
          <Card>
            <CardHeader title={active ? "Ajouter 30 jours" : "Obtenir l’accès Premium"} description={OFFER_HEADLINE} />
            <CardBody className="grid gap-4 text-sm">
              <p className="tabular text-3xl font-semibold text-text">
                {formatPrice(OFFER.priceCents)} <span className="text-base font-normal text-muted">pour {OFFER.durationDays} jours d’accès</span>
              </p>
              <p className="font-medium text-text">{OFFER_PAYMENT_NOTICE}</p>
              <p className="text-muted">{OFFER_EXPIRY_NOTICE}</p>
              <ol className="grid list-decimal gap-1.5 pl-5 text-muted">
                <li>Achetez sur la page Beacons de PRODUCT RADAR avec l’adresse de ce compte : <span className="text-text">{user.email}</span>.</li>
                <li>La commande est vérifiée dans le registre des ventes. Une page de confirmation de paiement ne suffit jamais à ouvrir l’accès.</li>
                <li>L’accès s’ouvre {activationDelayText()} ; une alerte apparaît alors dans l’application.</li>
              </ol>
              {buyUrl ? (
                <div>
                  <a href={buyUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses("primary", "lg")}>
                    Acheter {OFFER.durationDays} jours sur Beacons
                  </a>
                  <p className="mt-2 text-[13px] text-faint">Le paiement se fait sur Beacons. PRODUCT RADAR ne voit ni ne stocke vos données de carte.</p>
                </div>
              ) : (
                <Notice title="Vente pas encore ouverte">
                  La page d’achat n’est pas encore publiée. <Link href="/contact" className="text-link underline">Écrivez-nous</Link> pour être informé de l’ouverture.
                </Notice>
              )}
              <details>
                <summary className="cursor-pointer text-[13px] text-link">Conditions d’accès</summary>
                <ul className="mt-2 grid list-disc gap-1 pl-5 text-muted">
                  {ACCESS_CONDITIONS.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
                <p className="mt-2 text-muted">
                  Voir aussi les <Link href="/conditions" className="text-link underline">conditions générales</Link> et la{" "}
                  <Link href="/remboursement" className="text-link underline">politique de remboursement</Link>.
                </p>
              </details>
            </CardBody>
          </Card>
        ) : null}

        <Card>
          <CardHeader title="Historique des paiements" description="Le montant de chaque paiement reste celui de la commande, même si le tarif change ensuite." />
          {!user.emailVerified ? (
            <CardBody>
              <p className="text-sm text-muted">Confirmez votre adresse e-mail pour afficher les achats rattachés à ce compte.</p>
            </CardBody>
          ) : billing.payments.length === 0 ? (
            <CardBody>
              <p className="text-sm text-muted">Aucun paiement rattaché à ce compte.</p>
            </CardBody>
          ) : (
            <TableWrap label="Paiements">
              <thead>
                <tr>
                  <Th>Date d’achat</Th>
                  <Th>Commande</Th>
                  <Th className="text-right">Montant</Th>
                  <Th>Paiement</Th>
                  <Th>Vérification</Th>
                </tr>
              </thead>
              <tbody>
                {billing.payments.map((p) => (
                  <tr key={p.id}>
                    <Td className="whitespace-nowrap">{formatDateTime(p.purchasedAt)}</Td>
                    <Td className="text-muted">
                      {p.provider === "beacons" ? "Beacons" : "Manuel"} {p.providerOrderId}
                    </Td>
                    <Td className="tabular text-right whitespace-nowrap">{formatPrice(p.amountCents, p.currency)}</Td>
                    <Td>{PAYMENT_STATUS[p.status] ?? p.status}</Td>
                    <Td>{REVIEW_STATUS[p.reviewStatus] ?? p.reviewStatus}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>

        {billing.grants.length ? (
          <Card>
            <CardHeader title="Périodes d’accès" />
            <TableWrap label="Périodes d’accès">
              <thead>
                <tr>
                  <Th>Début</Th>
                  <Th>Fin</Th>
                  <Th>État</Th>
                </tr>
              </thead>
              <tbody>
                {billing.grants.map((g) => (
                  <tr key={g.id}>
                    <Td className="whitespace-nowrap">{formatDate(g.startsAt)}</Td>
                    <Td className="whitespace-nowrap">{formatDate(g.endsAt)}</Td>
                    <Td>{g.revokedAt ? `Retirée le ${formatDate(g.revokedAt)}` : g.endsAt < new Date() ? "Terminée" : g.startsAt > new Date() ? "À venir" : "En cours"}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </Card>
        ) : null}

        {billing.events.length ? (
          <Card>
            <CardHeader title="Journal de l’accès" />
            <CardBody>
              <ol className="grid gap-2 text-sm">
                {billing.events.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-text">
                      {EVENT_LABELS[e.kind] ?? e.kind}
                      {e.toStatus ? <span className="text-muted">, statut {SUBSCRIPTION_STATUS_LABELS[e.toStatus].toLowerCase()}</span> : null}
                    </span>
                    <span className="text-[13px] text-faint">{formatDateTime(e.createdAt)}</span>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        ) : null}
      </div>
    </>
  );
}
