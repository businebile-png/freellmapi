import Link from "next/link";
import { moveWatchAction, watchAction } from "@/app/app/actions";
import { PremiumNotice } from "@/components/app/access";
import { ScorePill, TrendBadge } from "@/components/app/score";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/client";
import { Card, CardBody, CardHeader, DemoBadge, EmptyState, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { formatDateTime } from "@/lib/format";
import { getAccessContext } from "@/lib/session";
import { listWatchlist, watchHistory } from "@/services/library";

export const metadata = { title: "Suivi" };

const EVENT_LABELS: Record<string, string> = {
  added: "Ajouté au suivi",
  removed: "Retiré du suivi",
  note: "Note modifiée",
  comment: "Commentaire",
  moved: "Ordre modifié",
};

export default async function WatchlistPage() {
  const { user, premium } = await getAccessContext("/app/suivi");
  if (!premium) {
    return (
      <>
        <PageHeader title="Liste de suivi" />
        <PremiumNotice feature="La liste de suivi" />
      </>
    );
  }
  const [items, events] = await Promise.all([listWatchlist(user.id), watchHistory(user.id, undefined, 30)]);
  return (
    <>
      <PageHeader
        title="Liste de suivi"
        description="Les produits suivis déclenchent les alertes de tendance et de nouvelles données selon vos préférences. Ouvrez une fiche pour ajouter une note ou un commentaire."
        actions={
          items.length ? (
            <ButtonLink href="/api/exports/suivi" variant="secondary" prefetch={false}>
              Exporter en CSV
            </ButtonLink>
          ) : null
        }
      />
      <div className="grid gap-4">
        {items.length === 0 ? (
          <EmptyState title="Aucun produit suivi" action={<ButtonLink href="/app/produits">Parcourir les produits</ButtonLink>}>
            Utilisez le bouton Suivre dans la liste des produits ou sur une fiche.
          </EmptyState>
        ) : (
          <Card>
            <TableWrap label="Produits suivis">
              <thead>
                <tr>
                  <Th className="w-12">Ordre</Th>
                  <Th>Produit</Th>
                  <Th>Score</Th>
                  <Th>Tendance</Th>
                  <Th>Note</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={item.productId}>
                    <Td className="tabular text-muted">{index + 1}</Td>
                    <Td className="min-w-44">
                      <Link href={`/app/produits/${item.slug}`} className="font-medium text-text hover:text-link">
                        {item.name}
                      </Link>
                      {item.isDemo ? (
                        <span className="ml-2 inline-flex align-middle">
                          <DemoBadge />
                        </span>
                      ) : null}
                      <p className="text-[13px] text-faint">{item.category}</p>
                    </Td>
                    <Td>
                      <ScorePill total={item.total} />
                    </Td>
                    <Td>
                      <TrendBadge status={item.trendStatus} />
                    </Td>
                    <Td className="max-w-64 text-[13px] text-muted">{item.note ? <span className="line-clamp-2">{item.note}</span> : <span className="text-faint">Aucune</span>}</Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        {index > 0 ? (
                          <form action={moveWatchAction}>
                            <input type="hidden" name="productId" value={item.productId} />
                            <input type="hidden" name="direction" value="up" />
                            <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                              Monter
                            </SubmitButton>
                          </form>
                        ) : null}
                        {index < items.length - 1 ? (
                          <form action={moveWatchAction}>
                            <input type="hidden" name="productId" value={item.productId} />
                            <input type="hidden" name="direction" value="down" />
                            <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                              Descendre
                            </SubmitButton>
                          </form>
                        ) : null}
                        <form action={watchAction}>
                          <input type="hidden" name="productId" value={item.productId} />
                          <input type="hidden" name="op" value="remove" />
                          <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                            Retirer
                          </SubmitButton>
                        </form>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </Card>
        )}
        <Card>
          <CardHeader title="Historique du suivi" description="Les 30 derniers événements, tous produits confondus." />
          <CardBody>
            {events.length === 0 ? (
              <p className="text-sm text-muted">Aucun événement.</p>
            ) : (
              <ol className="grid gap-2.5 text-sm">
                {events.map((e) => (
                  <li key={e.id} className="grid gap-0.5">
                    <p className="text-text">
                      <Link href={`/app/produits/${e.productSlug}`} className="font-medium hover:text-link">
                        {e.productName}
                      </Link>{" "}
                      : {EVENT_LABELS[e.kind] ?? e.kind}
                      {e.body ? <span className="text-muted">, {e.body}</span> : null}
                    </p>
                    <p className="text-[13px] text-faint">{formatDateTime(e.createdAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
