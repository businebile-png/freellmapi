import Link from "next/link";
import { clearHistoryAction } from "@/app/app/actions";
import { PremiumNotice } from "@/components/app/access";
import { ButtonLink } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/client";
import { Card, DemoBadge, EmptyState, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { formatDateTime } from "@/lib/format";
import { getAccessContext } from "@/lib/session";
import { viewHistory } from "@/services/library";

export const metadata = { title: "Historique" };

export default async function HistoryPage() {
  const { user, premium } = await getAccessContext("/app/historique");
  if (!premium) {
    return (
      <>
        <PageHeader title="Historique de consultation" />
        <PremiumNotice feature="L’historique de consultation" />
      </>
    );
  }
  const views = await viewHistory(user.id, 200);
  return (
    <>
      <PageHeader
        title="Historique de consultation"
        description="Les fiches ouvertes, au plus une entrée par produit toutes les dix minutes. Vous pouvez effacer cet historique à tout moment."
        actions={
          views.length ? (
            <form action={clearHistoryAction}>
              <ConfirmSubmit confirmMessage="Effacer tout l’historique de consultation ?" size="md">
                Effacer l’historique
              </ConfirmSubmit>
            </form>
          ) : null
        }
      />
      {views.length === 0 ? (
        <EmptyState title="Historique vide" action={<ButtonLink href="/app/produits">Parcourir les produits</ButtonLink>} />
      ) : (
        <Card>
          <TableWrap label="Historique de consultation">
            <thead>
              <tr>
                <Th>Produit</Th>
                <Th>Catégorie</Th>
                <Th>Consulté le</Th>
              </tr>
            </thead>
            <tbody>
              {views.map((v) => (
                <tr key={v.id}>
                  <Td>
                    <Link href={`/app/produits/${v.slug}`} className="font-medium text-text hover:text-link">
                      {v.name}
                    </Link>
                    {v.isDemo ? (
                      <span className="ml-2 inline-flex align-middle">
                        <DemoBadge />
                      </span>
                    ) : null}
                  </Td>
                  <Td className="text-muted">{v.category}</Td>
                  <Td className="whitespace-nowrap text-muted">{formatDateTime(v.viewedAt)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}
    </>
  );
}
