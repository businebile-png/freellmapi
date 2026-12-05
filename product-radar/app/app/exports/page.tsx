import Link from "next/link";
import { PremiumNotice } from "@/components/app/access";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, DemoBadge, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { formatDateTime } from "@/lib/format";
import { getAccessContext } from "@/lib/session";
import { listProducts } from "@/services/catalog";
import { listExports } from "@/services/exports";

export const metadata = { title: "Exports" };

export default async function ExportsPage() {
  const { user, premium } = await getAccessContext("/app/exports");
  if (!premium) {
    return (
      <>
        <PageHeader title="Exports" />
        <PremiumNotice feature="L’export PDF et CSV" />
      </>
    );
  }
  const [history, real, demo] = await Promise.all([
    listExports(user.id, 30),
    listProducts(user.id, { mode: "real", limit: 50 }),
    listProducts(user.id, { mode: "demo", limit: 50 }),
  ]);
  const rows = [...real.rows, ...demo.rows];

  return (
    <>
      <PageHeader
        title="Exports"
        description="Les fichiers CSV s’ouvrent dans un tableur (séparateur point-virgule, encodage UTF-8). Les rapports PDF indiquent les sources, les dates et les limites de chaque analyse."
      />
      <div className="grid gap-4">
        <Card>
          <CardHeader title="Exports de listes" />
          <CardBody className="flex flex-wrap gap-2">
            <ButtonLink href="/api/exports/produits" variant="secondary" prefetch={false}>
              Produits réels en CSV
            </ButtonLink>
            <ButtonLink href="/api/exports/produits?donnees=demo" variant="secondary" prefetch={false}>
              Produits de démonstration en CSV
            </ButtonLink>
            <ButtonLink href="/api/exports/suivi" variant="secondary" prefetch={false}>
              Liste de suivi en CSV
            </ButtonLink>
            <p className="w-full text-[13px] text-faint">
              Pour exporter une sélection filtrée, utilisez le bouton Exporter en CSV de la page Produits ; pour un comparatif, le bouton Rapport PDF du comparateur.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Rapports par produit" description="Rapport PDF complet ou relevés bruts en CSV." />
          {rows.length === 0 ? (
            <CardBody>
              <p className="text-sm text-muted">Aucun produit à exporter.</p>
            </CardBody>
          ) : (
            <TableWrap label="Exports par produit">
              <thead>
                <tr>
                  <Th>Produit</Th>
                  <Th className="text-right">Fichiers</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <Td>
                      <Link href={`/app/produits/${p.slug}`} className="text-text hover:text-link">
                        {p.name}
                      </Link>
                      {p.isDemo ? (
                        <span className="ml-2 inline-flex align-middle">
                          <DemoBadge />
                        </span>
                      ) : null}
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-2">
                        <ButtonLink href={`/api/exports/produit/${p.id}/pdf`} variant="ghost" size="sm" prefetch={false}>
                          PDF
                        </ButtonLink>
                        <ButtonLink href={`/api/exports/produit/${p.id}/csv`} variant="ghost" size="sm" prefetch={false}>
                          CSV
                        </ButtonLink>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>

        <Card>
          <CardHeader title="Historique des exports" description="Les 30 derniers fichiers générés." />
          {history.length === 0 ? (
            <CardBody>
              <p className="text-sm text-muted">Aucun export pour l’instant.</p>
            </CardBody>
          ) : (
            <TableWrap label="Historique des exports">
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Format</Th>
                  <Th>Contenu</Th>
                </tr>
              </thead>
              <tbody>
                {history.map((e) => (
                  <tr key={e.id}>
                    <Td className="whitespace-nowrap text-muted">{formatDateTime(e.createdAt)}</Td>
                    <Td className="uppercase">{e.format}</Td>
                    <Td>{e.target}</Td>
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
