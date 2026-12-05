import Link from "next/link";
import { redirect } from "next/navigation";
import { deleteComparisonAction, saveComparisonAction } from "@/app/app/actions";
import { DataModeSwitch, DemoNotice } from "@/components/app/access";
import { MeterBar, ScorePill, TrendBadge } from "@/components/app/score";
import { Button, ButtonLink } from "@/components/ui/button";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/ui/client";
import { Card, CardBody, CardHeader, DemoBadge, EmptyState, Notice, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Input, Label } from "@/components/ui/form";
import { buildComparisonConclusion, MAX_COMPARED, type CompareItem } from "@/features/compare/conclusion";
import { CRITERIA } from "@/features/scoring/radar-score";
import { formatDateTime, formatNumber, isoDay } from "@/lib/format";
import { param, params, query, type SearchParams } from "@/lib/search-params";
import { getAccessContext } from "@/lib/session";
import { getVisibleProductsByIds, listProducts } from "@/services/catalog";
import { listComparisons } from "@/services/library";
import { breakdownOf, getLatestScore } from "@/services/scoring";

export const metadata = { title: "Comparateur" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ComparePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { user, premium } = await getAccessContext("/app/comparer");
  const ids = [...new Set(params(sp, "ids").filter((id) => UUID.test(id)))];
  const selected = await getVisibleProductsByIds(user.id, ids.slice(0, 20));
  if (selected.some((p) => !p.isDemo) && !premium) redirect("/app/abonnement?acces=premium");

  const ordered = ids.map((id) => selected.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  const items: (CompareItem & { slug: string; category: string })[] = await Promise.all(
    ordered.map(async (p) => ({ id: p.id, name: p.name, slug: p.slug, category: p.category, isDemo: p.isDemo, score: breakdownOf(await getLatestScore(p.id)) })),
  );
  const choosing = items.length < 2 || param(sp, "choisir") === "1";
  const pickerMode = items.some((i) => i.isDemo) || !premium || param(sp, "donnees") === "demo" ? "demo" : "real";
  const [catalog, saved] = await Promise.all([
    choosing ? listProducts(user.id, { mode: pickerMode, limit: 100, sort: "name" }) : Promise.resolve(null),
    premium ? listComparisons(user.id) : Promise.resolve([]),
  ]);
  const conclusion = items.length >= 2 ? buildComparisonConclusion(items, isoDay(new Date())) : null;
  const idList = items.map((i) => i.id).join(",");

  return (
    <>
      <PageHeader
        title="Comparateur"
        description={`Jusqu’à ${MAX_COMPARED} produits côte à côte, critère par critère, avec une conclusion automatique qui ne prédit jamais de ventes.`}
        actions={
          items.length >= 2 && !choosing ? (
            <>
              <ButtonLink href={`/app/comparer${query({ ids: idList, choisir: 1 })}`} variant="secondary">
                Modifier la sélection
              </ButtonLink>
              {premium && conclusion && !conclusion.blocked ? (
                <ButtonLink href={`/api/exports/comparaison${query({ ids: idList })}`} variant="secondary" prefetch={false}>
                  Rapport PDF
                </ButtonLink>
              ) : null}
            </>
          ) : null
        }
      />

      <div className="grid gap-4">
        {choosing && catalog ? (
          <Card>
            <CardHeader title="Choisir les produits" description={`Cochez de 2 à ${MAX_COMPARED} produits.`} actions={<DataModeSwitch mode={pickerMode} premium={premium} basePath="/app/comparer" keep={{ choisir: "1" }} />} />
            <CardBody className="grid gap-4">
              {pickerMode === "demo" ? <DemoNotice /> : null}
              {catalog.rows.length === 0 ? (
                <EmptyState title="Aucun produit disponible" action={premium ? <ButtonLink href="/app/produits/nouveau">Ajouter un produit</ButtonLink> : null}>
                  Ajoutez au moins deux produits pour utiliser le comparateur.
                </EmptyState>
              ) : (
                <form method="get" className="grid gap-4">
                  <fieldset className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
                    <legend className="sr-only">Produits</legend>
                    {catalog.rows.map((p) => (
                      <label key={p.id} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-text">
                        <input type="checkbox" name="ids" value={p.id} defaultChecked={ids.includes(p.id)} className="size-4 shrink-0 accent-accent" />
                        <span className="min-w-0 truncate">{p.name}</span>
                        <span className="ml-auto shrink-0">
                          <ScorePill total={p.total} capped={p.capped ?? false} />
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <div>
                    <Button type="submit">Comparer</Button>
                  </div>
                </form>
              )}
            </CardBody>
          </Card>
        ) : null}

        {conclusion?.blocked ? <Notice tone="warning" title="Comparaison impossible">{conclusion.blocked}</Notice> : null}

        {items.length >= 2 && conclusion && !conclusion.blocked ? (
          <>
            {items.every((i) => i.isDemo) ? <DemoNotice /> : null}
            <Card>
              <CardHeader title="Conclusion automatique" description="Règles fixes appliquées aux scores et aux données manquantes." />
              <CardBody>
                <ul className="grid gap-1.5 text-sm text-text">
                  {conclusion.lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </CardBody>
            </Card>
            <Card>
              <TableWrap label="Comparaison critère par critère">
                <thead>
                  <tr>
                    <Th>Critère</Th>
                    {items.map((i) => (
                      <Th key={i.id} className="min-w-40">
                        <Link href={`/app/produits/${i.slug}`} className="text-text hover:text-link">
                          {i.name}
                        </Link>
                        {i.isDemo ? (
                          <span className="ml-2 inline-flex align-middle">
                            <DemoBadge />
                          </span>
                        ) : null}
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <Td className="font-medium">Score Radar</Td>
                    {items.map((i) => (
                      <Td key={i.id}>
                        <ScorePill total={i.score?.total} capped={i.score?.capped ?? false} />
                      </Td>
                    ))}
                  </tr>
                  <tr>
                    <Td className="font-medium">Tendance</Td>
                    {items.map((i) => (
                      <Td key={i.id}>
                        <TrendBadge status={i.score?.trend.status} />
                      </Td>
                    ))}
                  </tr>
                  {CRITERIA.map((c) => (
                    <tr key={c.key}>
                      <Td className="font-medium">
                        {c.label}
                        <span className="block text-[13px] font-normal text-faint">sur {c.max}</span>
                      </Td>
                      {items.map((i) => {
                        const r = i.score?.criteria.find((x) => x.key === c.key);
                        return (
                          <Td key={i.id}>
                            {r ? (
                              <div className="grid gap-1.5">
                                <span className="tabular text-sm">
                                  {formatNumber(r.points, 1)} / {r.max}
                                  {r.sufficient ? null : <span className="ml-1.5 text-[13px] text-warning">insuffisant</span>}
                                </span>
                                <MeterBar value={r.points} max={r.max} label={`${c.label} pour ${i.name}`} />
                              </div>
                            ) : (
                              <span className="text-faint">Non calculé</span>
                            )}
                          </Td>
                        );
                      })}
                    </tr>
                  ))}
                  <tr>
                    <Td className="font-medium">Confiance</Td>
                    {items.map((i) => (
                      <Td key={i.id} className="tabular">
                        {i.score ? `${formatNumber(Math.round(i.score.confidence * 100))} %` : "Non calculée"}
                      </Td>
                    ))}
                  </tr>
                </tbody>
              </TableWrap>
            </Card>
            {premium ? (
              <Card>
                <CardHeader title="Enregistrer ce comparatif" />
                <CardBody>
                  <ActionForm action={saveComparisonAction} resetOnSuccess className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="ids" value={idList} />
                    <div className="grid min-w-64 flex-1 gap-1.5">
                      <Label htmlFor="name">Nom du comparatif</Label>
                      <Input id="name" name="name" required maxLength={120} placeholder="Ex. Accessoires de cuisine, décembre" />
                    </div>
                    <SubmitButton>Enregistrer</SubmitButton>
                  </ActionForm>
                </CardBody>
              </Card>
            ) : null}
          </>
        ) : null}

        {premium ? (
          <Card>
            <CardHeader title="Comparatifs enregistrés" />
            {saved.length === 0 ? (
              <CardBody>
                <p className="text-sm text-muted">Aucun comparatif enregistré.</p>
              </CardBody>
            ) : (
              <TableWrap label="Comparatifs enregistrés">
                <thead>
                  <tr>
                    <Th>Nom</Th>
                    <Th>Produits</Th>
                    <Th>Créé le</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {saved.map((c) => (
                    <tr key={c.id}>
                      <Td>
                        <Link href={`/app/comparer${query({ ids: c.productIds.join(",") })}`} className="font-medium text-text hover:text-link">
                          {c.name}
                        </Link>
                      </Td>
                      <Td className="tabular">{c.productIds.length}</Td>
                      <Td className="whitespace-nowrap text-muted">{formatDateTime(c.createdAt)}</Td>
                      <Td className="text-right">
                        <form action={deleteComparisonAction}>
                          <input type="hidden" name="comparisonId" value={c.id} />
                          <ConfirmSubmit confirmMessage={`Supprimer le comparatif ${c.name} ?`}>Supprimer</ConfirmSubmit>
                        </form>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        ) : null}
      </div>
    </>
  );
}
