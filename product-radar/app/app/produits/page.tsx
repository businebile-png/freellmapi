import Link from "next/link";
import { toggleFavoriteAction, watchAction } from "@/app/app/actions";
import { DataModeSwitch, DemoNotice, Pagination } from "@/components/app/access";
import { ScorePill, TrendBadge } from "@/components/app/score";
import { Button, ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/client";
import { Card, DemoBadge, EmptyState, Notice, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Input, Label, Select } from "@/components/ui/form";
import { MAX_COMPARED } from "@/features/compare/conclusion";
import { TREND_LABELS, type TrendStatus } from "@/features/trends/trend";
import { formatShortDate } from "@/lib/format";
import { intParam, param, query, type SearchParams } from "@/lib/search-params";
import { getAccessContext } from "@/lib/session";
import { listCategories, listProducts } from "@/services/catalog";
import { favoriteIds, watchedIds } from "@/services/library";

export const metadata = { title: "Produits" };

const PAGE_SIZE = 25;
const TRENDS = Object.keys(TREND_LABELS) as TrendStatus[];
const SORTS = { score: "Score décroissant", name: "Nom", recent: "Mis à jour récemment" } as const;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { user, premium } = await getAccessContext("/app/produits");
  const mode = !premium || param(sp, "donnees") === "demo" ? "demo" : "real";
  const q = param(sp, "q").slice(0, 100);
  const category = param(sp, "categorie");
  const trendParam = param(sp, "tendance");
  const trend = TRENDS.includes(trendParam as TrendStatus) ? (trendParam as TrendStatus) : undefined;
  const minScore = intParam(sp, "score", 0, 0, 100);
  const sortParam = param(sp, "tri");
  const sort = sortParam in SORTS ? (sortParam as keyof typeof SORTS) : "score";
  const page = intParam(sp, "page", 1, 1, 10_000);

  const [{ rows, count }, categories, favorites, watched] = await Promise.all([
    listProducts(user.id, { q: q || undefined, category: category || undefined, trend, minScore: minScore || undefined, sort, mode, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
    listCategories(user.id, mode),
    premium ? favoriteIds(user.id) : Promise.resolve(new Set<string>()),
    premium ? watchedIds(user.id) : Promise.resolve(new Set<string>()),
  ]);

  const state = { q, categorie: category, tendance: trend, score: minScore || undefined, tri: sort === "score" ? undefined : sort, donnees: mode === "demo" ? "demo" : undefined };
  const filtered = Boolean(q || category || trend || minScore);
  const exportHref = `/api/exports/produits${query(state)}`;

  return (
    <>
      <PageHeader
        title="Produits"
        description="Recherchez, filtrez et ouvrez une fiche pour voir le détail du score, les sources et les offres concurrentes."
        actions={
          premium ? (
            <>
              <ButtonLink href="/app/produits/nouveau">Ajouter un produit</ButtonLink>
              <ButtonLink href={exportHref} variant="secondary" prefetch={false}>
                Exporter en CSV
              </ButtonLink>
            </>
          ) : null
        }
      />

      <div className="grid gap-4">
        {param(sp, "supprime") ? <Notice tone="positive">Produit supprimé, avec ses relevés et offres.</Notice> : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <DataModeSwitch mode={mode} premium={premium} basePath="/app/produits" keep={{ q, categorie: category }} />
          <p className="tabular text-sm text-muted">
            {count} produit{count > 1 ? "s" : ""}
          </p>
        </div>
        {mode === "demo" ? <DemoNotice /> : null}

        <form method="get" className="grid gap-3 rounded-lg border border-rule bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]" role="search" aria-label="Filtrer les produits">
          {mode === "demo" ? <input type="hidden" name="donnees" value="demo" /> : null}
          <div className="grid gap-1.5">
            <Label htmlFor="q">Recherche</Label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Nom ou catégorie" maxLength={100} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="categorie">Catégorie</Label>
            <Select id="categorie" name="categorie" defaultValue={category}>
              <option value="">Toutes</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tendance">Tendance</Label>
            <Select id="tendance" name="tendance" defaultValue={trend ?? ""}>
              <option value="">Toutes</option>
              {TRENDS.map((t) => (
                <option key={t} value={t}>
                  {TREND_LABELS[t]}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="score">Score minimum</Label>
            <Select id="score" name="score" defaultValue={String(minScore)}>
              <option value="0">Aucun</option>
              <option value="30">30 et plus</option>
              <option value="50">50 et plus</option>
              <option value="70">70 et plus</option>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tri">Tri</Label>
            <Select id="tri" name="tri" defaultValue={sort}>
              {Object.entries(SORTS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit">Filtrer</Button>
            {filtered ? (
              <ButtonLink href={`/app/produits${query({ donnees: state.donnees })}`} variant="ghost">
                Effacer
              </ButtonLink>
            ) : null}
          </div>
        </form>

        {rows.length === 0 ? (
          <EmptyState
            title={filtered ? "Aucun produit ne correspond à ces filtres" : mode === "demo" ? "Le jeu de démonstration n’est pas chargé" : "Aucun produit réel pour l’instant"}
            action={!filtered && mode === "real" ? <ButtonLink href="/app/produits/nouveau">Ajouter un produit</ButtonLink> : null}
          >
            {filtered
              ? "Élargissez la recherche ou retirez un filtre."
              : mode === "real"
                ? "Créez une fiche, importez un fichier CSV depuis Sources et imports, puis ajoutez des relevés pour obtenir un score."
                : "Un administrateur peut le charger depuis l’espace d’administration."}
          </EmptyState>
        ) : (
          <Card>
            <form id="comparer" method="get" action="/app/comparer" className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3">
              <p className="text-sm text-muted">Cochez de 2 à {MAX_COMPARED} produits du même type de données pour les comparer.</p>
              <Button type="submit" variant="secondary" size="sm">
                Comparer la sélection
              </Button>
            </form>
            <TableWrap label="Liste des produits">
              <thead>
                <tr>
                  <Th className="w-10">
                    <span className="sr-only">Sélection</span>
                  </Th>
                  <Th>Produit</Th>
                  <Th>Score</Th>
                  <Th>Tendance</Th>
                  <Th>Dernier calcul</Th>
                  {premium ? <Th className="text-right">Actions</Th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const isFavorite = favorites.has(p.id);
                  const isWatched = watched.has(p.id);
                  return (
                    <tr key={p.id}>
                      <Td>
                        <input type="checkbox" name="ids" value={p.id} form="comparer" className="size-4 accent-accent" aria-label={`Sélectionner ${p.name} pour la comparaison`} />
                      </Td>
                      <Td className="min-w-48">
                        <Link href={`/app/produits/${p.slug}`} className="font-medium text-text hover:text-link">
                          {p.name}
                        </Link>
                        {p.isDemo ? (
                          <span className="ml-2 inline-flex align-middle">
                            <DemoBadge />
                          </span>
                        ) : null}
                        <p className="text-[13px] text-faint">
                          {p.category}
                          {p.ownerId === null ? ", catalogue partagé" : ""}
                        </p>
                      </Td>
                      <Td>
                        <ScorePill total={p.total} capped={p.capped ?? false} />
                      </Td>
                      <Td>
                        <TrendBadge status={p.trendStatus} />
                      </Td>
                      <Td className="tabular whitespace-nowrap text-muted">{formatShortDate(p.computedAt)}</Td>
                      {premium ? (
                        <Td>
                          <div className="flex justify-end gap-1.5">
                            <form action={toggleFavoriteAction}>
                              <input type="hidden" name="productId" value={p.id} />
                              <SubmitButton variant={isFavorite ? "secondary" : "ghost"} size="sm" pendingLabel="…">
                                {isFavorite ? "Retirer des favoris" : "Favori"}
                              </SubmitButton>
                            </form>
                            <form action={watchAction}>
                              <input type="hidden" name="productId" value={p.id} />
                              <input type="hidden" name="op" value={isWatched ? "remove" : "add"} />
                              <SubmitButton variant={isWatched ? "secondary" : "ghost"} size="sm" pendingLabel="…">
                                {isWatched ? "Ne plus suivre" : "Suivre"}
                              </SubmitButton>
                            </form>
                          </div>
                        </Td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>
          </Card>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={count} href={(n) => `/app/produits${query({ ...state, page: n })}`} />
      </div>
    </>
  );
}
