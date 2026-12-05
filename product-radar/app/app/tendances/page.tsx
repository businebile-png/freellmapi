import Link from "next/link";
import { DataModeSwitch, DemoNotice } from "@/components/app/access";
import { ScorePill, TrendBadge } from "@/components/app/score";
import { Sparkline } from "@/components/charts/line-chart";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, DemoBadge, EmptyState, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { METRIC_LABELS_FR } from "@/features/analyst/analysis";
import { TREND_LABELS, TREND_RULES, type TrendStatus } from "@/features/trends/trend";
import { formatNumber } from "@/lib/format";
import { param, query, type SearchParams } from "@/lib/search-params";
import { getAccessContext } from "@/lib/session";
import { trendOverview } from "@/services/scoring";

export const metadata = { title: "Tendances" };

const ORDER: TrendStatus[] = ["emerging", "growing", "stable", "declining", "insufficient"];
const DESCRIPTIONS: Record<TrendStatus, string> = {
  emerging: "Forte hausse partie d’un niveau bas",
  growing: `Hausse d’au moins ${Math.round(TREND_RULES.growing * 100)} %`,
  stable: "Variation contenue",
  declining: `Baisse d’au moins ${Math.round(Math.abs(TREND_RULES.declining) * 100)} %`,
  insufficient: `Moins de ${TREND_RULES.minPoints} relevés ou de ${TREND_RULES.minSpanDays} jours`,
};

const pct = (ratio: number | null) => (ratio === null ? "Non calculée" : `${ratio >= 0 ? "+" : ""}${formatNumber(ratio * 100)} %`);

export default async function TrendsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { user, premium } = await getAccessContext("/app/tendances");
  const mode = !premium || param(sp, "donnees") === "demo" ? "demo" : "real";
  const statusParam = param(sp, "tendance");
  const status = ORDER.includes(statusParam as TrendStatus) ? (statusParam as TrendStatus) : null;
  const rows = await trendOverview(user.id, mode);
  const counts = Object.fromEntries(ORDER.map((s) => [s, rows.filter((r) => (r.trendStatus ?? "insufficient") === s).length])) as Record<TrendStatus, number>;
  const visible = rows
    .filter((r) => !status || (r.trendStatus ?? "insufficient") === status)
    .sort((a, b) => ORDER.indexOf((a.trendStatus ?? "insufficient") as TrendStatus) - ORDER.indexOf((b.trendStatus ?? "insufficient") as TrendStatus) || (b.changeRatio ?? -9) - (a.changeRatio ?? -9));
  const donnees = mode === "demo" ? "demo" : undefined;

  return (
    <>
      <PageHeader
        title="Radar des tendances"
        description={`Chaque produit est classé en comparant la moyenne récente de sa série d’intérêt à la période précédente (au moins ${TREND_RULES.minPoints} relevés sur ${TREND_RULES.minSpanDays} jours).`}
      />
      <div className="grid gap-4">
        <DataModeSwitch mode={mode} premium={premium} basePath="/app/tendances" keep={{ tendance: status ?? undefined }} />
        {mode === "demo" ? <DemoNotice /> : null}

        <nav aria-label="Filtrer par tendance" className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {ORDER.map((s) => (
            <Link
              key={s}
              href={`/app/tendances${query({ donnees, tendance: status === s ? undefined : s })}`}
              aria-current={status === s}
              className="grid gap-1 rounded-lg border border-rule bg-surface px-4 py-3 hover:border-rule-strong aria-[current=true]:border-accent"
            >
              <span className="text-[13px] text-muted">{TREND_LABELS[s]}</span>
              <span className="tabular text-2xl font-semibold text-text">{counts[s]}</span>
              <span className="text-[13px] text-faint">{DESCRIPTIONS[s]}</span>
            </Link>
          ))}
        </nav>

        {visible.length === 0 ? (
          <EmptyState
            title={rows.length === 0 ? "Aucun produit à classer" : "Aucun produit dans cette catégorie de tendance"}
            action={rows.length === 0 && premium && mode === "real" ? <ButtonLink href="/app/produits/nouveau">Ajouter un produit</ButtonLink> : null}
          >
            {rows.length === 0
              ? "Ajoutez des produits avec une série d’intérêt (recherche, demande, consultations Wikipédia) pour alimenter le radar."
              : "Choisissez une autre catégorie de tendance."}
          </EmptyState>
        ) : (
          <Card>
            <CardHeader title={status ? TREND_LABELS[status] : "Tous les produits"} description={`${visible.length} produit(s)`} />
            <TableWrap label="Tendances des produits">
              <thead>
                <tr>
                  <Th>Produit</Th>
                  <Th>Tendance</Th>
                  <Th className="text-right">Variation</Th>
                  <Th>Série</Th>
                  <Th>Score</Th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id}>
                    <Td className="min-w-48">
                      <Link href={`/app/produits/${r.slug}`} className="font-medium text-text hover:text-link">
                        {r.name}
                      </Link>
                      {r.isDemo ? (
                        <span className="ml-2 inline-flex align-middle">
                          <DemoBadge />
                        </span>
                      ) : null}
                      {r.reason ? <p className="mt-0.5 max-w-md text-[13px] text-faint">{r.reason}</p> : null}
                    </Td>
                    <Td>
                      <TrendBadge status={r.trendStatus} />
                    </Td>
                    <Td className="tabular text-right whitespace-nowrap">{pct(r.changeRatio)}</Td>
                    <Td>
                      <div className="grid gap-1">
                        <Sparkline points={r.series} label={`Série ${r.metric ? METRIC_LABELS_FR[r.metric] : ""} de ${r.name}`} />
                        <span className="text-xs text-faint">{r.metric ? METRIC_LABELS_FR[r.metric] : "Aucune série"}</span>
                      </div>
                    </Td>
                    <Td>
                      <ScorePill total={r.total} capped={r.capped ?? false} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </Card>
        )}
        <Card>
          <CardHeader title="Règles de classement" />
          <CardBody>
            <ul className="grid gap-1 text-sm text-muted">
              <li>Au moins {TREND_RULES.minPoints} relevés couvrant {TREND_RULES.minSpanDays} jours, sinon la tendance reste en données insuffisantes.</li>
              <li>Deux périodes comparées, chacune d’au moins {TREND_RULES.minPointsPerWindow} relevés et de {TREND_RULES.maxWindowDays} jours au plus.</li>
              <li>En progression au-delà de +{Math.round(TREND_RULES.growing * 100)} %, en baisse en deçà de {Math.round(TREND_RULES.declining * 100)} %, stable entre les deux.</li>
              <li>Émergent : hausse d’au moins +{Math.round(TREND_RULES.emergingGrowth * 100)} % depuis un niveau de départ inférieur au quart du maximum observé.</li>
            </ul>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
