import Link from "next/link";
import { resendVerificationAction } from "@/app/(auth)/actions";
import { DemoNotice } from "@/components/app/access";
import { ScorePill, TrendBadge } from "@/components/app/score";
import { ButtonLink } from "@/components/ui/button";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Card, CardBody, CardHeader, DemoBadge, EmptyState, Notice, PageHeader, Stat, TableWrap, Td, Th } from "@/components/ui/display";
import { OFFER_HEADLINE, OFFER_PAYMENT_NOTICE } from "@/config/offer";
import { SUBSCRIPTION_STATUS_LABELS } from "@/features/billing/entitlement";
import { formatDate, formatDateTime } from "@/lib/format";
import { param, type SearchParams } from "@/lib/search-params";
import { getAccessContext } from "@/lib/session";
import { listAlerts } from "@/services/alerts";
import { listProducts } from "@/services/catalog";
import { listWatchlist, viewHistory } from "@/services/library";

export const metadata = { title: "Tableau de bord" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { user, premium, staff, entitlement } = await getAccessContext("/app");
  const mode = premium ? "real" : "demo";
  const [top, alerts] = await Promise.all([listProducts(user.id, { mode, limit: 6 }), listAlerts(user.id, { limit: 5 })]);
  const [watchlist, views] = premium ? await Promise.all([listWatchlist(user.id), viewHistory(user.id, 5)]) : [[], []];
  const unread = alerts.filter((a) => !a.readAt).length;

  return (
    <>
      <PageHeader
        title={`Bonjour ${user.name.split(" ")[0]}`}
        description="Vos produits à l’étude, leurs scores et les derniers signaux."
        actions={
          premium ? (
            <>
              <ButtonLink href="/app/produits/nouveau">Ajouter un produit</ButtonLink>
              <ButtonLink href="/app/sources" variant="secondary">
                Importer un fichier CSV
              </ButtonLink>
            </>
          ) : (
            <ButtonLink href="/app/abonnement">Voir l’accès Premium</ButtonLink>
          )
        }
      />

      <div className="grid gap-4">
        {param(sp, "bienvenue") ? (
          <Notice tone="positive" title="Compte créé">
            Un lien de confirmation vient d’être envoyé à {user.email}. La confirmation de l’adresse permet d’activer automatiquement un accès Premium acheté avec cette adresse.
          </Notice>
        ) : null}
        {param(sp, "verifie") && param(sp, "error") ? (
          <Notice tone="warning" title="Lien de confirmation invalide">
            Ce lien a expiré ou a déjà servi. Demandez un nouveau lien ci-dessous ou depuis la page Compte.
          </Notice>
        ) : param(sp, "verifie") && user.emailVerified ? (
          <Notice tone="positive" title="Adresse e-mail confirmée">
            Si un paiement vérifié correspond à cette adresse, l’accès Premium est maintenant ouvert.
          </Notice>
        ) : null}
        {param(sp, "acces") === "refuse" ? (
          <Notice tone="danger" title="Accès refusé">
            Cette partie est réservée à l’équipe PRODUCT RADAR.
          </Notice>
        ) : null}
        {!user.emailVerified ? (
          <Notice tone="warning" title="Adresse e-mail à confirmer">
            <ActionForm action={resendVerificationAction} className="mt-1">
              <p>Confirmez {user.email} avec le lien reçu par e-mail. Sans confirmation, un achat ne peut pas être rattaché automatiquement à votre compte.</p>
              <div className="mt-3">
                <SubmitButton variant="secondary" size="sm" pendingLabel="Envoi…">
                  Renvoyer le lien de confirmation
                </SubmitButton>
              </div>
            </ActionForm>
          </Notice>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Accès"
            value={staff ? "Équipe" : SUBSCRIPTION_STATUS_LABELS[entitlement?.status ?? "none"]}
            detail={entitlement?.premium ? `Jusqu’au ${formatDate(entitlement.accessEndsAt)}` : staff ? "Accès complet pour le support" : "Aucun renouvellement automatique"}
          />
          <Stat label={premium ? "Produits réels" : "Produits de démonstration"} value={top.count} detail={premium ? "Catalogue partagé et vos fiches" : "Données fictives"} />
          <Stat label="Produits suivis" value={premium ? watchlist.length : "Premium"} detail="Liste de suivi" />
          <Stat label="Alertes non lues" value={unread} detail="Dans l’application uniquement" />
        </div>

        {!premium ? (
          <Card>
            <CardHeader title="Accès Premium" description={OFFER_HEADLINE} />
            <CardBody className="grid gap-3 text-sm text-muted">
              <p>{OFFER_PAYMENT_NOTICE}</p>
              <p>
                Le Premium ouvre les données réelles, vos propres fiches produit, les imports CSV, les connecteurs, l’analyste, le suivi, les alertes et les exports PDF et CSV.
              </p>
              <div>
                <ButtonLink href="/app/abonnement">Voir l’offre et l’état de mon accès</ButtonLink>
              </div>
            </CardBody>
          </Card>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader
              title={premium ? "Meilleurs scores" : "Meilleurs scores de la démonstration"}
              description="Classement par Score Radar, recalculé à chaque nouvelle donnée."
              actions={
                <Link href={premium ? "/app/produits" : "/app/produits?donnees=demo"} className="text-sm text-link hover:underline">
                  Tous les produits
                </Link>
              }
            />
            {!premium ? (
              <div className="px-5 pt-4">
                <DemoNotice />
              </div>
            ) : null}
            {top.rows.length === 0 ? (
              <CardBody>
                <EmptyState title="Aucun produit pour l’instant" action={premium ? <ButtonLink href="/app/produits/nouveau">Ajouter un produit</ButtonLink> : null}>
                  {premium
                    ? "Ajoutez une fiche produit, importez un fichier CSV ou activez un connecteur pour obtenir un premier score."
                    : "Le jeu de démonstration n’est pas chargé sur cette installation."}
                </EmptyState>
              </CardBody>
            ) : (
              <TableWrap label="Meilleurs scores">
                <thead>
                  <tr>
                    <Th>Produit</Th>
                    <Th>Score</Th>
                    <Th>Tendance</Th>
                  </tr>
                </thead>
                <tbody>
                  {top.rows.map((p) => (
                    <tr key={p.id}>
                      <Td>
                        <Link href={`/app/produits/${p.slug}`} className="font-medium text-text hover:text-link">
                          {p.name}
                        </Link>
                        <span className="ml-2 inline-flex align-middle">{p.isDemo ? <DemoBadge /> : null}</span>
                        <p className="text-[13px] text-faint">{p.category}</p>
                      </Td>
                      <Td>
                        <ScorePill total={p.total} capped={p.capped ?? false} />
                      </Td>
                      <Td>
                        <TrendBadge status={p.trendStatus} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>

          <div className="grid content-start gap-4">
            <Card>
              <CardHeader
                title="Dernières alertes"
                actions={
                  <Link href="/app/alertes" className="text-sm text-link hover:underline">
                    Toutes les alertes
                  </Link>
                }
              />
              <CardBody>
                {alerts.length === 0 ? (
                  <p className="text-sm text-muted">Aucune alerte. Les règles d’alerte se créent depuis la page Alertes.</p>
                ) : (
                  <ul className="grid gap-3">
                    {alerts.map((a) => (
                      <li key={a.id} className="grid gap-0.5">
                        <p className={`text-sm ${a.readAt ? "text-muted" : "font-medium text-text"}`}>{a.title}</p>
                        <p className="text-[13px] text-faint">{formatDateTime(a.createdAt)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            {premium ? (
              <Card>
                <CardHeader
                  title="Consultés récemment"
                  actions={
                    <Link href="/app/historique" className="text-sm text-link hover:underline">
                      Historique
                    </Link>
                  }
                />
                <CardBody>
                  {views.length === 0 ? (
                    <p className="text-sm text-muted">Les fiches que vous ouvrez apparaîtront ici.</p>
                  ) : (
                    <ul className="grid gap-2">
                      {views.map((v) => (
                        <li key={v.id} className="flex items-baseline justify-between gap-3 text-sm">
                          <Link href={`/app/produits/${v.slug}`} className="truncate text-text hover:text-link">
                            {v.name}
                          </Link>
                          <span className="shrink-0 text-[13px] text-faint">{formatDateTime(v.viewedAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardBody>
              </Card>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}
