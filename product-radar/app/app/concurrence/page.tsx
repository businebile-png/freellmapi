import Link from "next/link";
import { createCompetitorAction } from "@/app/app/actions";
import { DataModeSwitch, DemoNotice } from "@/components/app/access";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Card, CardBody, CardHeader, DemoBadge, EmptyState, Notice, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Field, Input, Textarea } from "@/components/ui/form";
import { formatShortDate } from "@/lib/format";
import { param, type SearchParams } from "@/lib/search-params";
import { getAccessContext } from "@/lib/session";
import { listCompetitors } from "@/services/catalog";

export const metadata = { title: "Concurrence" };

export default async function CompetitorsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { user, premium } = await getAccessContext("/app/concurrence");
  const mode = !premium || param(sp, "donnees") === "demo" ? "demo" : "real";
  const competitors = await listCompetitors(user.id, mode);

  return (
    <>
      <PageHeader
        title="Veille concurrentielle"
        description="Les concurrents et leurs offres proviennent de vos saisies, de vos fichiers CSV ou d’API autorisées. PRODUCT RADAR ne collecte aucun site sans autorisation."
      />
      <div className="grid gap-4">
        {param(sp, "supprime") ? <Notice tone="positive">Concurrent supprimé avec ses offres ; les scores concernés ont été recalculés.</Notice> : null}
        <DataModeSwitch mode={mode} premium={premium} basePath="/app/concurrence" />
        {mode === "demo" ? <DemoNotice /> : null}

        {competitors.length === 0 ? (
          <EmptyState title="Aucun concurrent enregistré">
            Ajoutez un concurrent ci-dessous, ou saisissez une offre depuis une fiche produit : le concurrent est alors créé automatiquement.
          </EmptyState>
        ) : (
          <Card>
            <TableWrap label="Concurrents">
              <thead>
                <tr>
                  <Th>Concurrent</Th>
                  <Th className="text-right">Offres relevées</Th>
                  <Th>Dernier relevé</Th>
                  <Th>Site</Th>
                </tr>
              </thead>
              <tbody>
                {competitors.map((c) => (
                  <tr key={c.id}>
                    <Td className="min-w-48">
                      <Link href={`/app/concurrence/${c.id}`} className="font-medium text-text hover:text-link">
                        {c.name}
                      </Link>
                      {c.isDemo ? (
                        <span className="ml-2 inline-flex align-middle">
                          <DemoBadge />
                        </span>
                      ) : null}
                      {c.notes ? <p className="mt-0.5 line-clamp-2 max-w-md text-[13px] text-faint">{c.notes}</p> : null}
                    </Td>
                    <Td className="tabular text-right">{c.offers}</Td>
                    <Td className="tabular whitespace-nowrap">{c.lastSeen ? formatShortDate(c.lastSeen) : "Aucun"}</Td>
                    <Td>
                      {c.website ? (
                        <a href={c.website} target="_blank" rel="noopener noreferrer nofollow" className="text-link hover:underline">
                          Ouvrir le site
                        </a>
                      ) : (
                        <span className="text-faint">Non renseigné</span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </Card>
        )}

        {premium && mode === "real" ? (
          <Card>
            <CardHeader title="Ajouter un concurrent" description="Les offres se rattachent ensuite depuis chaque fiche produit ou par import CSV." />
            <CardBody>
              <ActionForm action={createCompetitorAction} resetOnSuccess className="grid gap-4 sm:grid-cols-2">
                <Field label="Nom" htmlFor="name">
                  <Input id="name" name="name" required maxLength={120} />
                </Field>
                <Field label="Site (facultatif)" htmlFor="website">
                  <Input id="website" name="website" type="url" maxLength={500} placeholder="https://" />
                </Field>
                <Field label="Notes (facultatives)" htmlFor="notes" className="sm:col-span-2">
                  <Textarea id="notes" name="notes" maxLength={2000} />
                </Field>
                <div>
                  <SubmitButton>Ajouter</SubmitButton>
                </div>
              </ActionForm>
            </CardBody>
          </Card>
        ) : null}
      </div>
    </>
  );
}
