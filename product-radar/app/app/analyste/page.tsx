import Link from "next/link";
import { runAnalysisAction } from "@/app/app/actions";
import { PremiumNotice } from "@/components/app/access";
import { Button } from "@/components/ui/button";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, DemoBadge, EmptyState, Notice, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Checkbox, Label, Select } from "@/components/ui/form";
import type { AnalysisContent } from "@/features/analyst/analysis";
import { formatDateTime, formatShortDate } from "@/lib/format";
import { param, type SearchParams } from "@/lib/search-params";
import { getAccessContext } from "@/lib/session";
import { generativeAvailable, GENERATIVE_DAILY_LIMIT, getLatestAnalysis, listAnalyses } from "@/services/analyst";
import { getVisibleProduct, getVisibleProductsByIds, listProducts } from "@/services/catalog";

export const metadata = { title: "Analyste" };

const PRIORITY_TONES = { haute: "danger", moyenne: "warning", basse: "neutral" } as const;

function AnalysisView({ content }: { content: AnalysisContent }) {
  return (
    <div className="grid gap-5">
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold text-text">Faits</h3>
        <p className="text-[13px] text-faint">Tirés des données enregistrées, avec leur source et leur date.</p>
        {content.facts.length === 0 ? (
          <p className="text-sm text-muted">Aucune donnée enregistrée pour ce produit.</p>
        ) : (
          <ul className="grid gap-2">
            {content.facts.map((f, i) => (
              <li key={`${i}-${f.text}`} className="text-sm text-text">
                {f.text}
                <span className="block text-[13px] text-faint">
                  Source : {f.source}, {formatShortDate(f.date)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold text-text">Estimations</h3>
        <p className="text-[13px] text-faint">Déductions calculées, avec leur méthode.</p>
        {content.estimates.length === 0 ? (
          <p className="text-sm text-muted">Pas assez de données pour une estimation.</p>
        ) : (
          <ul className="grid gap-2">
            {content.estimates.map((e, i) => (
              <li key={`${i}-${e.text}`} className="text-sm text-text">
                {e.text}
                <span className="block text-[13px] text-faint">Méthode : {e.method}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold text-text">Hypothèses</h3>
        <p className="text-[13px] text-faint">Pistes à vérifier, jamais des certitudes.</p>
        <ul className="grid gap-1.5">
          {content.hypotheses.map((h, i) => (
            <li key={`${i}-${h.text}`} className="text-sm text-text">
              {h.text}
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold text-text">Recommandations</h3>
        <ul className="grid gap-2">
          {content.recommendations.map((r, i) => (
            <li key={`${i}-${r.text}`} className="flex items-start gap-2.5 text-sm text-text">
              <Badge tone={PRIORITY_TONES[r.priority]}>Priorité {r.priority}</Badge>
              <span className="pt-0.5">{r.text}</span>
            </li>
          ))}
        </ul>
      </section>
      {content.warnings.length ? (
        <Notice tone="warning" title="Limites de cette analyse">
          <ul className="grid gap-1">
            {content.warnings.map((w, i) => (
              <li key={`${i}-${w}`}>{w}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
    </div>
  );
}

export default async function AnalystPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { user, premium } = await getAccessContext("/app/analyste");
  if (!premium) {
    return (
      <>
        <PageHeader title="Analyste" description="Une lecture structurée de chaque produit : faits, estimations, hypothèses et recommandations." />
        <PremiumNotice feature="L’analyste" />
      </>
    );
  }
  const slug = param(sp, "produit");
  const [real, demo, product, history] = await Promise.all([
    listProducts(user.id, { mode: "real", limit: 200, sort: "name" }),
    listProducts(user.id, { mode: "demo", limit: 200, sort: "name" }),
    slug ? getVisibleProduct(user.id, slug) : Promise.resolve(null),
    listAnalyses(user.id, 15),
  ]);
  const latest = product ? await getLatestAnalysis(user.id, product.id) : null;
  const historyProducts = await getVisibleProductsByIds(user.id, [...new Set(history.map((h) => h.productId))]);
  const nameOf = new Map(historyProducts.map((p) => [p.id, p]));
  const generative = generativeAvailable();

  return (
    <>
      <PageHeader
        title="Analyste"
        description="L’analyse sépare ce qui est observé, ce qui est calculé, ce qui reste à vérifier et ce qu’il faut faire ensuite. Elle n’invente aucun chiffre et ne prédit pas de ventes."
      />
      <div className="grid gap-4">
        <Card>
          <CardBody>
            <form method="get" className="flex flex-wrap items-end gap-3">
              <div className="grid min-w-64 flex-1 gap-1.5">
                <Label htmlFor="produit">Produit à analyser</Label>
                <Select id="produit" name="produit" defaultValue={product?.slug ?? ""} required>
                  <option value="" disabled>
                    Choisir un produit
                  </option>
                  {real.rows.length ? (
                    <optgroup label="Données réelles">
                      {real.rows.map((p) => (
                        <option key={p.id} value={p.slug}>
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {demo.rows.length ? (
                    <optgroup label="Démonstration">
                      {demo.rows.map((p) => (
                        <option key={p.id} value={p.slug}>
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </Select>
              </div>
              <Button type="submit" variant="secondary">
                Ouvrir
              </Button>
            </form>
          </CardBody>
        </Card>

        {slug && !product ? <Notice tone="warning">Produit introuvable ou non accessible.</Notice> : null}

        {product ? (
          <Card>
            <CardHeader
              title={
                <span className="inline-flex items-center gap-2">
                  <Link href={`/app/produits/${product.slug}`} className="hover:text-link">
                    {product.name}
                  </Link>
                  {product.isDemo ? <DemoBadge /> : null}
                </span>
              }
              description={latest ? `Dernière analyse du ${formatDateTime(latest.createdAt)}, ${latest.mode === "generative" ? "rédigée avec l’IA puis vérifiée" : "calculée à partir des données"}.` : "Aucune analyse pour ce produit."}
            />
            <CardBody className="grid gap-5">
              <ActionForm action={runAnalysisAction.bind(null, product.id)} className="grid gap-3">
                {generative ? (
                  <Checkbox
                    name="generative"
                    label={`Rédiger les estimations, hypothèses et recommandations avec l’IA (${GENERATIVE_DAILY_LIMIT} par jour au maximum ; tout énoncé citant un chiffre absent des données est écarté)`}
                  />
                ) : (
                  <p className="text-[13px] text-faint">La rédaction par IA n’est pas configurée sur cette installation : l’analyse est calculée par des règles fixes.</p>
                )}
                <div>
                  <SubmitButton pendingLabel="Analyse en cours…">{latest ? "Relancer l’analyse" : "Lancer l’analyse"}</SubmitButton>
                </div>
              </ActionForm>
              {latest ? <AnalysisView content={latest.content} /> : null}
            </CardBody>
          </Card>
        ) : (
          <EmptyState title="Choisissez un produit">L’analyse s’appuie uniquement sur les relevés, offres et scores enregistrés pour ce produit.</EmptyState>
        )}

        <Card>
          <CardHeader title="Analyses récentes" />
          {history.length === 0 ? (
            <CardBody>
              <p className="text-sm text-muted">Aucune analyse lancée pour l’instant.</p>
            </CardBody>
          ) : (
            <TableWrap label="Analyses récentes">
              <thead>
                <tr>
                  <Th>Produit</Th>
                  <Th>Mode</Th>
                  <Th>Date</Th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => {
                  const p = nameOf.get(h.productId);
                  return (
                    <tr key={h.id}>
                      <Td>
                        {p ? (
                          <Link href={`/app/analyste?produit=${p.slug}`} className="text-text hover:text-link">
                            {p.name}
                          </Link>
                        ) : (
                          <span className="text-faint">Produit supprimé</span>
                        )}
                      </Td>
                      <Td>{h.mode === "generative" ? "Rédigée avec l’IA" : "Calculée"}</Td>
                      <Td className="whitespace-nowrap text-muted">{formatDateTime(h.createdAt)}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>
          )}
        </Card>
      </div>
    </>
  );
}
