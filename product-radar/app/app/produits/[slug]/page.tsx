import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  addMetricAction,
  addOfferAction,
  deleteMetricAction,
  deleteOfferAction,
  deleteProductAction,
  refreshConnectorsAction,
  toggleFavoriteAction,
  watchAction,
  watchCommentAction,
  watchNoteAction,
} from "@/app/app/actions";
import { DemoNotice } from "@/components/app/access";
import { ScoreBreakdown, TrendBadge } from "@/components/app/score";
import { LineChart } from "@/components/charts/line-chart";
import { ButtonLink } from "@/components/ui/button";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, DefinitionList, DemoBadge, EmptyState, Notice, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/form";
import { METRIC_KINDS, type MetricKind } from "@/database/schema";
import { METRIC_LABELS_FR } from "@/features/analyst/analysis";
import { RISK_FLAG_LABELS } from "@/features/scoring/radar-score";
import { TREND_LABELS } from "@/features/trends/trend";
import { formatCents, formatDateTime, formatNumber, formatShortDate, isoDay } from "@/lib/format";
import { param, type SearchParams } from "@/lib/search-params";
import { getAccessContext, roleOf } from "@/lib/session";
import { canEdit, getVisibleProduct, listSources, METRIC_UNITS } from "@/services/catalog";
import { favoriteIds, listWatchlist, recordView, watchHistory } from "@/services/library";
import { breakdownOf, getLatestScore, getScoreHistory, loadScoreContext } from "@/services/scoring";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

export const metadata: Metadata = { title: "Fiche produit" };

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const metricValue = (metric: MetricKind, value: number, currency: string | null) =>
  metric === "price" ? formatCents(value, currency ?? "EUR") : `${formatNumber(value, metric === "rating" ? 1 : 0)} ${METRIC_UNITS[metric]}`;

const WATCH_EVENT_LABELS: Record<string, string> = {
  added: "Ajouté au suivi",
  removed: "Retiré du suivi",
  note: "Note modifiée",
  comment: "Commentaire",
  moved: "Ordre modifié",
};

export default async function ProductPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const { user, premium } = await getAccessContext(`/app/produits/${slug}`);
  const product = await getVisibleProduct(user.id, slug);
  if (!product) notFound();
  if (!product.isDemo && !premium) redirect("/app/abonnement?acces=premium");

  const actor = { id: user.id, role: roleOf(user) };
  const editable = premium && canEdit(actor, product.ownerId);
  const [context, snapshot, history] = await Promise.all([loadScoreContext(product.id, isoDay(new Date())), getLatestScore(product.id), getScoreHistory(product.id, 30)]);
  const score = breakdownOf(snapshot);
  const { metrics, offers, chosen } = context;

  let isFavorite = false;
  let watchItem: { note: string | null } | undefined;
  let events: Awaited<ReturnType<typeof watchHistory>> = [];
  let sources: Awaited<ReturnType<typeof listSources>> = [];
  if (premium) {
    const [favs, watchlist, ev, src] = await Promise.all([
      favoriteIds(user.id),
      listWatchlist(user.id),
      watchHistory(user.id, product.id, 30),
      editable ? listSources(user.id, product.isDemo ? "demo" : "real") : Promise.resolve([]),
    ]);
    isFavorite = favs.has(product.id);
    watchItem = watchlist.find((w) => w.productId === product.id);
    events = ev;
    sources = src.filter((s) => s.connector === null && (s.ownerId === user.id || (s.ownerId === null && actor.role === "admin")));
    try {
      await recordView(user.id, product.id);
    } catch (error) {
      console.error("[produit] view history not recorded", error);
    }
  }

  // Sources actually used by this product, with freshness.
  const usedSources = new Map<string, { name: string; kind: string; reliability: number; url: string | null; termsUrl: string | null; last: string; count: number }>();
  for (const m of metrics) {
    const s = usedSources.get(m.sourceId) ?? { name: m.sourceName, kind: m.sourceKind, reliability: m.sourceReliability, url: m.sourceUrl, termsUrl: m.sourceTermsUrl, last: m.observedOn, count: 0 };
    s.count += 1;
    if (m.observedOn > s.last) s.last = m.observedOn;
    usedSources.set(m.sourceId, s);
  }
  for (const o of offers) {
    const s = usedSources.get(o.sourceId) ?? { name: o.sourceName, kind: "", reliability: 0, url: null, termsUrl: null, last: o.observedOn, count: 0 };
    s.count += 1;
    if (o.observedOn > s.last) s.last = o.observedOn;
    usedSources.set(o.sourceId, s);
  }
  const recentMetrics = [...metrics].sort((a, b) => b.observedOn.localeCompare(a.observedOn)).slice(0, 40);
  const today = isoDay(new Date());

  return (
    <>
      <PageHeader
        title={product.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{product.category}</span>
            {product.isDemo ? <DemoBadge /> : <Badge>{product.ownerId === null ? "Catalogue partagé" : "Fiche privée"}</Badge>}
            {score ? <TrendBadge status={score.trend.status} /> : null}
          </span>
        }
        actions={
          <>
            {editable ? (
              <ButtonLink href={`/app/produits/${product.slug}/modifier`} variant="secondary">
                Modifier
              </ButtonLink>
            ) : null}
            {premium ? (
              <>
                <ButtonLink href={`/app/analyste?produit=${product.slug}`} variant="secondary">
                  Analyser
                </ButtonLink>
                <ButtonLink href={`/api/exports/produit/${product.id}/pdf`} variant="secondary" prefetch={false}>
                  Rapport PDF
                </ButtonLink>
              </>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4">
        {param(sp, "cree") ? <Notice tone="positive">Fiche créée. Ajoutez des relevés ou des offres pour obtenir un score complet.</Notice> : null}
        {param(sp, "modifie") ? <Notice tone="positive">Modifications enregistrées, score recalculé.</Notice> : null}
        {product.isDemo ? <DemoNotice /> : null}
        {product.description ? <p className="max-w-prose text-muted">{product.description}</p> : null}

        {premium ? (
          <div className="flex flex-wrap gap-2">
            <form action={toggleFavoriteAction}>
              <input type="hidden" name="productId" value={product.id} />
              <SubmitButton variant="secondary" size="sm" pendingLabel="…">
                {isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}
              </SubmitButton>
            </form>
            <form action={watchAction}>
              <input type="hidden" name="productId" value={product.id} />
              <input type="hidden" name="op" value={watchItem ? "remove" : "add"} />
              <SubmitButton variant="secondary" size="sm" pendingLabel="…">
                {watchItem ? "Retirer du suivi" : "Suivre ce produit"}
              </SubmitButton>
            </form>
            <ButtonLink href={`/app/comparer?ids=${product.id}`} variant="ghost" size="sm">
              Comparer avec d’autres produits
            </ButtonLink>
            <ButtonLink href={`/api/exports/produit/${product.id}/csv`} variant="ghost" size="sm" prefetch={false}>
              Relevés en CSV
            </ButtonLink>
          </div>
        ) : (
          <Notice title="Lecture seule">Les actions (favoris, suivi, analyse, exports, saisie) sont réservées à l’accès Premium.</Notice>
        )}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader title="Score Radar" description="Six critères notés à partir des données enregistrées. Aucun critère n’est estimé sans donnée." />
            <CardBody>{score ? <ScoreBreakdown score={score} /> : <p className="text-sm text-muted">Score non calculé pour l’instant.</p>}</CardBody>
          </Card>
          <div className="grid content-start gap-4">
            <Card>
              <CardHeader title="Tendance" description="Moyenne récente comparée à la période précédente." />
              <CardBody className="grid gap-3 text-sm">
                {score ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <TrendBadge status={score.trend.status} />
                      {score.trendMetric ? <span className="text-muted">Série utilisée : {METRIC_LABELS_FR[score.trendMetric]}</span> : null}
                    </div>
                    <p className="text-muted">{score.trend.reason}</p>
                    {score.trend.recent && score.trend.previous ? (
                      <DefinitionList
                        items={[
                          { term: "Période récente", detail: `${formatShortDate(score.trend.recent.from)} au ${formatShortDate(score.trend.recent.to)}, moyenne ${formatNumber(score.trend.recent.average, 1)}` },
                          { term: "Période précédente", detail: `${formatShortDate(score.trend.previous.from)} au ${formatShortDate(score.trend.previous.to)}, moyenne ${formatNumber(score.trend.previous.average, 1)}` },
                        ]}
                      />
                    ) : null}
                  </>
                ) : (
                  <p className="text-muted">{TREND_LABELS.insufficient}.</p>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Évolution du score" description="Un point par recalcul ayant changé le résultat." />
              <CardBody>
                <LineChart points={history.map((h) => ({ date: isoDay(h.computedAt), value: h.total }))} label="Évolution du Score Radar" unit="/ 100" />
              </CardBody>
            </Card>
            {product.riskFlags.length ? (
              <Card>
                <CardHeader title="Points de vigilance" />
                <CardBody>
                  <ul className="grid gap-1 text-sm text-muted">
                    {product.riskFlags.map((f) => (
                      <li key={f}>{RISK_FLAG_LABELS[f]}</li>
                    ))}
                  </ul>
                </CardBody>
              </Card>
            ) : null}
          </div>
        </div>

        <Card>
          <CardHeader title="Séries de données" description="Pour chaque indicateur, la source qui compte le plus de relevés est retenue, comme pour le calcul du score." />
          <CardBody>
            {chosen.length === 0 ? (
              <EmptyState title="Aucun relevé">Ajoutez un relevé ci-dessous, importez un fichier CSV ou actualisez les connecteurs.</EmptyState>
            ) : (
              <div className="grid gap-6 md:grid-cols-2">
                {chosen.map(({ metric, rows }) => (
                  <div key={metric} className="grid gap-2">
                    <h3 className="text-sm font-medium text-text">
                      {cap(METRIC_LABELS_FR[metric])} <span className="font-normal text-faint">({rows[0].sourceName})</span>
                    </h3>
                    <LineChart
                      points={rows.map((r) => ({ date: r.observedOn, value: r.value }))}
                      label={cap(METRIC_LABELS_FR[metric])}
                      format={(v) => metricValue(metric, v, rows[0].currency)}
                    />
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Relevés enregistrés" description={`${metrics.length} relevé(s). Les 40 plus récents sont affichés ; l’export CSV les contient tous.`} />
          {recentMetrics.length ? (
            <TableWrap label="Relevés enregistrés">
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Indicateur</Th>
                  <Th className="text-right">Valeur</Th>
                  <Th>Source</Th>
                  {editable ? <Th className="text-right">Action</Th> : null}
                </tr>
              </thead>
              <tbody>
                {recentMetrics.map((m) => (
                  <tr key={m.id}>
                    <Td className="tabular whitespace-nowrap">{formatShortDate(m.observedOn)}</Td>
                    <Td>{cap(METRIC_LABELS_FR[m.metric])}</Td>
                    <Td className="tabular text-right whitespace-nowrap">{metricValue(m.metric, m.value, m.currency)}</Td>
                    <Td className="text-muted">{m.sourceName}</Td>
                    {editable ? (
                      <Td className="text-right">
                        <form action={deleteMetricAction}>
                          <input type="hidden" name="pointId" value={m.id} />
                          <ConfirmSubmit confirmMessage="Supprimer ce relevé ? Le score sera recalculé.">Supprimer</ConfirmSubmit>
                        </form>
                      </Td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          ) : (
            <CardBody>
              <p className="text-sm text-muted">Aucun relevé pour ce produit.</p>
            </CardBody>
          )}
          {editable ? (
            <div className="border-t border-rule px-5 py-4">
              <h3 className="mb-3 text-sm font-semibold text-text">Ajouter un relevé</h3>
              <ActionForm action={addMetricAction.bind(null, product.id)} resetOnSuccess className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]">
                <div className="grid gap-1.5">
                  <Label htmlFor="metric">Indicateur</Label>
                  <Select id="metric" name="metric" required defaultValue="">
                    <option value="" disabled>
                      Choisir
                    </option>
                    {METRIC_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {cap(METRIC_LABELS_FR[k])} ({METRIC_UNITS[k]})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="value">Valeur</Label>
                  <Input id="value" name="value" inputMode="decimal" required placeholder="Ex. 24,90" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="currency">Devise (prix)</Label>
                  <Input id="currency" name="currency" maxLength={3} defaultValue="EUR" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="observedOn">Date du relevé</Label>
                  <Input id="observedOn" name="observedOn" type="date" required max={today} defaultValue={today} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="sourceId">Source</Label>
                  <Select id="sourceId" name="sourceId" defaultValue="">
                    <option value="">Saisie manuelle</option>
                    {sources.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex items-end">
                  <SubmitButton>Ajouter</SubmitButton>
                </div>
              </ActionForm>
            </div>
          ) : null}
        </Card>

        <Card>
          <CardHeader
            title="Offres concurrentes"
            description="Saisies à la main, importées en CSV ou issues d’une API autorisée. Aucune collecte automatique de sites tiers."
          />
          {offers.length ? (
            <TableWrap label="Offres concurrentes">
              <thead>
                <tr>
                  <Th>Concurrent</Th>
                  <Th>Offre</Th>
                  <Th className="text-right">Prix</Th>
                  <Th className="text-right">Note</Th>
                  <Th className="text-right">Avis</Th>
                  <Th>Relevé le</Th>
                  {editable ? <Th className="text-right">Action</Th> : null}
                </tr>
              </thead>
              <tbody>
                {offers.map((o) => (
                  <tr key={o.id}>
                    <Td>
                      <Link href={`/app/concurrence/${o.competitorId}`} className="text-text hover:text-link">
                        {o.competitorName}
                      </Link>
                    </Td>
                    <Td className="min-w-48">
                      {o.url ? (
                        <a href={o.url} target="_blank" rel="noopener noreferrer nofollow" className="text-link hover:underline">
                          {o.title}
                        </a>
                      ) : (
                        o.title
                      )}
                      <p className="text-[13px] text-faint">Source : {o.sourceName}</p>
                    </Td>
                    <Td className="tabular text-right whitespace-nowrap">{o.priceCents === null ? "Non relevé" : formatCents(o.priceCents, o.currency)}</Td>
                    <Td className="tabular text-right">{o.rating === null ? "Non relevée" : `${formatNumber(o.rating, 1)} / 5`}</Td>
                    <Td className="tabular text-right">{o.reviewCount === null ? "Non relevé" : formatNumber(o.reviewCount)}</Td>
                    <Td className="tabular whitespace-nowrap">{formatShortDate(o.observedOn)}</Td>
                    {editable ? (
                      <Td className="text-right">
                        <form action={deleteOfferAction}>
                          <input type="hidden" name="offerId" value={o.id} />
                          <ConfirmSubmit confirmMessage="Supprimer cette offre ? Le score sera recalculé.">Supprimer</ConfirmSubmit>
                        </form>
                      </Td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          ) : (
            <CardBody>
              <p className="text-sm text-muted">Aucune offre concurrente relevée. Le critère Concurrence reste alors en données insuffisantes.</p>
            </CardBody>
          )}
          {editable ? (
            <div className="border-t border-rule px-5 py-4">
              <h3 className="mb-3 text-sm font-semibold text-text">Ajouter une offre</h3>
              <ActionForm action={addOfferAction.bind(null, product.id)} resetOnSuccess className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Concurrent" htmlFor="competitor">
                  <Input id="competitor" name="competitor" required maxLength={120} placeholder="Nom de la boutique" />
                </Field>
                <Field label="Titre de l’offre" htmlFor="title">
                  <Input id="title" name="title" maxLength={200} />
                </Field>
                <Field label="Lien (facultatif)" htmlFor="url">
                  <Input id="url" name="url" type="url" maxLength={500} placeholder="https://" />
                </Field>
                <Field label="Date du relevé" htmlFor="offerDate">
                  <Input id="offerDate" name="observedOn" type="date" max={today} defaultValue={today} />
                </Field>
                <Field label="Prix" htmlFor="price">
                  <Input id="price" name="price" inputMode="decimal" placeholder="Ex. 19,90" />
                </Field>
                <Field label="Devise" htmlFor="offerCurrency">
                  <Input id="offerCurrency" name="currency" maxLength={3} defaultValue="EUR" />
                </Field>
                <Field label="Note sur 5" htmlFor="rating">
                  <Input id="rating" name="rating" inputMode="decimal" placeholder="Ex. 4,3" />
                </Field>
                <Field label="Nombre d’avis" htmlFor="reviews">
                  <Input id="reviews" name="reviews" inputMode="numeric" />
                </Field>
                <Field label="Source" htmlFor="offerSource">
                  <Select id="offerSource" name="sourceId" defaultValue="">
                    <option value="">Saisie manuelle</option>
                    {sources.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="flex items-end">
                  <SubmitButton>Ajouter l’offre</SubmitButton>
                </div>
              </ActionForm>
            </div>
          ) : null}
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Sources et fraîcheur" description="Chaque donnée garde sa source, sa date et ses conditions d’utilisation." />
            <CardBody>
              {usedSources.size === 0 ? (
                <p className="text-sm text-muted">Aucune source utilisée pour l’instant.</p>
              ) : (
                <ul className="grid gap-3 text-sm">
                  {[...usedSources.entries()].map(([id, s]) => (
                    <li key={id} className="grid gap-0.5">
                      <p className="font-medium text-text">{s.name}</p>
                      <p className="text-[13px] text-muted">
                        {s.count} donnée(s), la plus récente du {formatShortDate(s.last)}
                        {s.reliability ? `, fiabilité ${s.reliability} sur 5` : ""}
                      </p>
                      <p className="flex flex-wrap gap-x-3 text-[13px]">
                        {s.url ? (
                          <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-link hover:underline">
                            Site de la source
                          </a>
                        ) : null}
                        {s.termsUrl ? (
                          <a href={s.termsUrl} target="_blank" rel="noopener noreferrer" className="text-link hover:underline">
                            Conditions d’utilisation
                          </a>
                        ) : null}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Connecteurs" description="Collecte par API officielle uniquement, avec cache et limites de fréquence." />
            <CardBody className="grid gap-3 text-sm">
              <DefinitionList
                items={[
                  { term: "Article Wikipédia", detail: product.wikipediaArticle ?? "Non renseigné" },
                  { term: "Requête de recherche", detail: product.searchQuery ?? "Non renseignée" },
                ]}
              />
              {product.isDemo ? (
                <p className="text-muted">Les connecteurs ne s’appliquent pas aux produits de démonstration.</p>
              ) : editable ? (
                <ActionForm action={refreshConnectorsAction.bind(null, product.id)}>
                  <SubmitButton variant="secondary" pendingLabel="Collecte en cours…">
                    Actualiser maintenant
                  </SubmitButton>
                </ActionForm>
              ) : (
                <p className="text-muted">Les produits du catalogue partagé sont actualisés par l’automatisation quotidienne.</p>
              )}
            </CardBody>
          </Card>
        </div>

        {premium && watchItem ? (
          <Card>
            <CardHeader title="Suivi" description="Note, commentaires et historique de ce produit dans votre liste de suivi." />
            <CardBody className="grid gap-5 lg:grid-cols-2">
              <div className="grid content-start gap-5">
                <ActionForm action={watchNoteAction.bind(null, product.id)} className="grid gap-2">
                  <Label htmlFor="note">Note</Label>
                  <Textarea id="note" name="note" maxLength={2000} defaultValue={watchItem.note ?? ""} />
                  <div>
                    <SubmitButton variant="secondary" size="sm">
                      Enregistrer la note
                    </SubmitButton>
                  </div>
                </ActionForm>
                <ActionForm action={watchCommentAction.bind(null, product.id)} resetOnSuccess className="grid gap-2">
                  <Label htmlFor="comment">Nouveau commentaire</Label>
                  <Textarea id="comment" name="comment" required maxLength={2000} />
                  <div>
                    <SubmitButton variant="secondary" size="sm">
                      Ajouter le commentaire
                    </SubmitButton>
                  </div>
                </ActionForm>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-text">Historique</h3>
                {events.length === 0 ? (
                  <p className="text-sm text-muted">Aucun événement.</p>
                ) : (
                  <ol className="grid gap-2.5 text-sm">
                    {events.map((e) => (
                      <li key={e.id} className="grid gap-0.5">
                        <p className="text-text">
                          {WATCH_EVENT_LABELS[e.kind] ?? e.kind}
                          {e.body ? <span className="text-muted"> : {e.body}</span> : null}
                        </p>
                        <p className="text-[13px] text-faint">{formatDateTime(e.createdAt)}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </CardBody>
          </Card>
        ) : null}

        {editable ? (
          <Card>
            <CardHeader title="Zone sensible" />
            <CardBody className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">La suppression efface la fiche, ses relevés, ses offres et son historique de score.</p>
              <form action={deleteProductAction}>
                <input type="hidden" name="productId" value={product.id} />
                <ConfirmSubmit confirmMessage={`Supprimer définitivement ${product.name} ?`} size="md">
                  Supprimer le produit
                </ConfirmSubmit>
              </form>
            </CardBody>
          </Card>
        ) : null}
      </div>
    </>
  );
}
