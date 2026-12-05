import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { deleteCompetitorAction } from "@/app/app/actions";
import { DemoNotice } from "@/components/app/access";
import { ConfirmSubmit } from "@/components/ui/client";
import { Card, CardBody, CardHeader, DemoBadge, EmptyState, PageHeader, Stat, TableWrap, Td, Th } from "@/components/ui/display";
import { formatCents, formatNumber, formatShortDate } from "@/lib/format";
import { getAccessContext, roleOf } from "@/lib/session";
import { canEdit, getCompetitorOffers } from "@/services/catalog";

export const metadata = { title: "Concurrent" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CompetitorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { user, premium } = await getAccessContext(`/app/concurrence/${id}`);
  const data = await getCompetitorOffers(user.id, id);
  if (!data) notFound();
  const { competitor, offers } = data;
  if (!competitor.isDemo && !premium) redirect("/app/abonnement?acces=premium");
  const editable = premium && canEdit({ id: user.id, role: roleOf(user) }, competitor.ownerId);
  const prices = offers.map((o) => o.priceCents).filter((v): v is number => v !== null);
  const ratings = offers.map((o) => o.rating).filter((v): v is number => v !== null);
  const products = new Set(offers.map((o) => o.productId)).size;

  return (
    <>
      <PageHeader
        title={competitor.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            {competitor.isDemo ? <DemoBadge /> : null}
            {competitor.website ? (
              <a href={competitor.website} target="_blank" rel="noopener noreferrer nofollow" className="text-link hover:underline">
                {competitor.website}
              </a>
            ) : (
              <span>Site non renseigné</span>
            )}
          </span>
        }
        actions={
          <Link href="/app/concurrence" className="text-sm text-link hover:underline">
            Tous les concurrents
          </Link>
        }
      />
      <div className="grid gap-4">
        {competitor.isDemo ? <DemoNotice /> : null}
        {competitor.notes ? <p className="max-w-prose text-muted">{competitor.notes}</p> : null}
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Offres relevées" value={offers.length} detail={`Sur ${products} produit(s)`} />
          <Stat label="Prix relevés" value={prices.length ? `${formatCents(Math.min(...prices))} à ${formatCents(Math.max(...prices))}` : "Aucun"} detail="Fourchette observée" />
          <Stat label="Note moyenne" value={ratings.length ? `${formatNumber(ratings.reduce((a, b) => a + b, 0) / ratings.length, 1)} / 5` : "Aucune"} detail={`${ratings.length} note(s) relevée(s)`} />
        </div>
        <Card>
          <CardHeader title="Historique des offres" description="Toutes les offres relevées pour ce concurrent, par produit et par date." />
          {offers.length === 0 ? (
            <CardBody>
              <EmptyState title="Aucune offre relevée">Ajoutez une offre depuis une fiche produit ou importez un fichier CSV d’offres.</EmptyState>
            </CardBody>
          ) : (
            <TableWrap label="Offres du concurrent">
              <thead>
                <tr>
                  <Th>Produit</Th>
                  <Th>Offre</Th>
                  <Th className="text-right">Prix</Th>
                  <Th className="text-right">Note</Th>
                  <Th className="text-right">Avis</Th>
                  <Th>Relevé le</Th>
                  <Th>Source</Th>
                </tr>
              </thead>
              <tbody>
                {offers.map((o) => (
                  <tr key={o.id}>
                    <Td>
                      <Link href={`/app/produits/${o.productSlug}`} className="text-text hover:text-link">
                        {o.productName}
                      </Link>
                    </Td>
                    <Td className="min-w-40">
                      {o.url ? (
                        <a href={o.url} target="_blank" rel="noopener noreferrer nofollow" className="text-link hover:underline">
                          {o.title}
                        </a>
                      ) : (
                        o.title
                      )}
                    </Td>
                    <Td className="tabular text-right whitespace-nowrap">{o.priceCents === null ? "Non relevé" : formatCents(o.priceCents, o.currency)}</Td>
                    <Td className="tabular text-right">{o.rating === null ? "Non relevée" : `${formatNumber(o.rating, 1)} / 5`}</Td>
                    <Td className="tabular text-right">{o.reviewCount === null ? "Non relevé" : formatNumber(o.reviewCount)}</Td>
                    <Td className="tabular whitespace-nowrap">{formatShortDate(o.observedOn)}</Td>
                    <Td className="text-muted">{o.sourceName}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>
        {editable ? (
          <Card>
            <CardHeader title="Zone sensible" />
            <CardBody className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">La suppression efface le concurrent et toutes ses offres, puis recalcule les scores concernés.</p>
              <form action={deleteCompetitorAction}>
                <input type="hidden" name="competitorId" value={competitor.id} />
                <ConfirmSubmit confirmMessage={`Supprimer ${competitor.name} et ses offres ?`} size="md">
                  Supprimer le concurrent
                </ConfirmSubmit>
              </form>
            </CardBody>
          </Card>
        ) : null}
      </div>
    </>
  );
}
