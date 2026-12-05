import Link from "next/link";
import { toggleFavoriteAction } from "@/app/app/actions";
import { PremiumNotice } from "@/components/app/access";
import { ScorePill, TrendBadge } from "@/components/app/score";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/client";
import { Card, DemoBadge, EmptyState, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { formatShortDate } from "@/lib/format";
import { getAccessContext } from "@/lib/session";
import { listFavorites } from "@/services/library";

export const metadata = { title: "Favoris" };

export default async function FavoritesPage() {
  const { user, premium } = await getAccessContext("/app/favoris");
  if (!premium) {
    return (
      <>
        <PageHeader title="Favoris" />
        <PremiumNotice feature="La liste de favoris" />
      </>
    );
  }
  const favorites = await listFavorites(user.id);
  return (
    <>
      <PageHeader title="Favoris" description="Les produits que vous avez marqués pour y revenir rapidement." />
      {favorites.length === 0 ? (
        <EmptyState title="Aucun favori" action={<ButtonLink href="/app/produits">Parcourir les produits</ButtonLink>}>
          Utilisez le bouton Favori dans la liste des produits ou sur une fiche.
        </EmptyState>
      ) : (
        <Card>
          <TableWrap label="Favoris">
            <thead>
              <tr>
                <Th>Produit</Th>
                <Th>Score</Th>
                <Th>Tendance</Th>
                <Th>Ajouté le</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {favorites.map((f) => (
                <tr key={f.productId}>
                  <Td className="min-w-48">
                    <Link href={`/app/produits/${f.slug}`} className="font-medium text-text hover:text-link">
                      {f.name}
                    </Link>
                    {f.isDemo ? (
                      <span className="ml-2 inline-flex align-middle">
                        <DemoBadge />
                      </span>
                    ) : null}
                    <p className="text-[13px] text-faint">{f.category}</p>
                  </Td>
                  <Td>
                    <ScorePill total={f.total} />
                  </Td>
                  <Td>
                    <TrendBadge status={f.trendStatus} />
                  </Td>
                  <Td className="tabular whitespace-nowrap text-muted">{formatShortDate(f.addedAt)}</Td>
                  <Td className="text-right">
                    <form action={toggleFavoriteAction}>
                      <input type="hidden" name="productId" value={f.productId} />
                      <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                        Retirer
                      </SubmitButton>
                    </form>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}
    </>
  );
}
