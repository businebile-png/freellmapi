import { purgeDemoAction, runJobAction, seedDemoAction } from "@/app/admin/actions";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, Notice, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { formatDateTime } from "@/lib/format";
import { isAdmin, requireRole } from "@/lib/session";
import { adminOverview } from "@/services/admin";
import { connectorStatuses } from "@/services/connectors";

export const metadata = { title: "Sources et connecteurs" };

export default async function AdminSourcesPage() {
  const viewer = await requireRole(["admin", "support"]);
  const admin = isAdmin(viewer);
  const [connectors, overview] = await Promise.all([connectorStatuses(), adminOverview()]);

  return (
    <>
      <PageHeader title="Sources et connecteurs" description="API autorisées interrogées pour les produits réels, et jeu de démonstration." />
      <div className="grid gap-4">
        <Card>
          <CardHeader
            title="Connecteurs"
            description="Chaque connecteur écrit dans une source du catalogue partagé, jamais dans les données de démonstration. Les conditions d’utilisation de chaque API s’appliquent."
            actions={
              admin ? (
                <ActionForm action={runJobAction}>
                  <input type="hidden" name="job" value="refresh_connectors" />
                  <SubmitButton variant="secondary" size="sm" pendingLabel="Actualisation…">Tout actualiser maintenant</SubmitButton>
                </ActionForm>
              ) : null
            }
          />
          <TableWrap label="Connecteurs">
            <thead>
              <tr>
                <Th>Connecteur</Th>
                <Th>Champ du produit</Th>
                <Th>Configuration</Th>
                <Th>Dernière collecte</Th>
                <Th>Conditions</Th>
              </tr>
            </thead>
            <tbody>
              {connectors.map((c) => (
                <tr key={c.key} className="align-top">
                  <Td>
                    <span className="font-medium text-text">{c.label}</span>
                    <p className="max-w-sm text-[13px] text-faint">{c.description}</p>
                  </Td>
                  <Td className="text-muted">{c.productField}</Td>
                  <Td>{c.missingConfiguration ? <Badge tone="warning">{c.missingConfiguration}</Badge> : <Badge tone="positive">Prêt</Badge>}</Td>
                  <Td className="text-muted">
                    {c.source?.lastRefreshedAt ? (
                      <>
                        <span className="whitespace-nowrap">{formatDateTime(c.source.lastRefreshedAt)}</span>
                        <p className="text-[13px]">
                          {c.source.lastStatus === "ok" ? "Réussie" : c.source.lastStatus === "error" ? "En erreur" : c.source.lastStatus}
                          {c.source.lastError ? ` : ${c.source.lastError}` : ""}
                        </p>
                      </>
                    ) : (
                      "Jamais"
                    )}
                  </Td>
                  <Td>
                    <a href={c.termsUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-link hover:underline">Conditions de l’API</a>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <CardBody>
            <p className="text-[13px] text-faint">
              L’actualisation passe par l’automatisation « Actualisation des connecteurs » : chaque exécution est enregistrée avec ses tentatives dans Automatisations.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Jeu de démonstration" description="Données fictives, toujours signalées comme telles et jamais mélangées aux données réelles." />
          <CardBody className="grid gap-4">
            <p className="text-sm text-muted">
              {overview.demoProducts} produit(s) de démonstration chargé(s). Les clients sans accès Premium ne voient que ces données.
            </p>
            {admin ? (
              <div className="flex flex-wrap gap-3">
                <ActionForm action={seedDemoAction}>
                  <ConfirmSubmit variant="secondary" size="md" confirmMessage="Recharger le jeu de démonstration ? Les favoris et suivis posés sur des produits de démonstration seront perdus.">
                    Recharger la démonstration
                  </ConfirmSubmit>
                </ActionForm>
                <ActionForm action={purgeDemoAction}>
                  <ConfirmSubmit size="md" confirmMessage="Supprimer toutes les données de démonstration ? Les données réelles ne sont pas touchées.">
                    Supprimer la démonstration
                  </ConfirmSubmit>
                </ActionForm>
              </div>
            ) : (
              <Notice title="Lecture seule">Le rechargement et la suppression sont réservés aux administrateurs.</Notice>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
