/**
 * Wikipedia page views (Wikimedia REST API, per-article endpoint).
 * Public data; Wikimedia asks API clients to send a descriptive User-Agent
 * with a way to contact the operator.
 * Daily views are averaged per 7-day block to smooth weekday effects.
 */
import type { MetricPoint } from "@/services/catalog";
import { env } from "@/lib/env";
import { ConnectorError, fetchJson, type FetchJsonOptions } from "@/services/connectors/http";

type PageviewsResponse = { items?: { timestamp: string; views: number }[] };

export const WIKIPEDIA_SOURCE = {
  name: "Wikipédia, consultations des articles (Wikimedia)",
  kind: "api" as const,
  url: "https://wikimedia.org/api/rest_v1/",
  termsUrl: "https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use",
  termsNotes:
    "API publique de Wikimedia. Données de consultation réutilisables librement. User-Agent descriptif avec contact obligatoire ; volume de requêtes modéré.",
  reliability: 4,
};

const compact = (date: Date) => date.toISOString().slice(0, 10).replaceAll("-", "");

export function parseArticle(reference: string): { project: string; title: string } | null {
  const match = reference.match(/^([a-z]{2,3}):(.+)$/);
  if (!match) return null;
  return { project: `${match[1]}.wikipedia.org`, title: match[2].trim().replaceAll(" ", "_") };
}

export function userAgent(): string {
  const e = env();
  const contact = e.CONNECTOR_CONTACT_URL || `${e.APP_URL}/contact`;
  return `PRODUCT-RADAR/1.0 (${contact})`;
}

/** Groups daily views into 7-day blocks ending on the last day; returns the daily average of each full block. */
export function weeklyAverages(items: { timestamp: string; views: number }[]): MetricPoint[] {
  const daily = items
    .map((i) => ({ date: `${i.timestamp.slice(0, 4)}-${i.timestamp.slice(4, 6)}-${i.timestamp.slice(6, 8)}`, views: i.views }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const points: MetricPoint[] = [];
  for (let end = daily.length; end - 7 >= 0; end -= 7) {
    const block = daily.slice(end - 7, end);
    const average = block.reduce((sum, d) => sum + d.views, 0) / 7;
    points.unshift({ metric: "wiki_pageviews", value: Math.round(average * 10) / 10, currency: null, observedOn: block[6].date });
  }
  return points;
}

export async function collectWikipediaPageviews(article: string, today: Date, options: Pick<FetchJsonOptions, "fetchImpl" | "sleep"> = {}): Promise<MetricPoint[]> {
  const parsed = parseArticle(article);
  if (!parsed) throw new ConnectorError("Référence d’article invalide (format attendu : fr:Titre).");
  const end = new Date(today.getTime() - 86_400_000);
  const start = new Date(end.getTime() - 125 * 86_400_000);
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${parsed.project}/all-access/user/${encodeURIComponent(parsed.title)}/daily/${compact(start)}/${compact(end)}`;
  try {
    const data = await fetchJson<PageviewsResponse>(url, {
      headers: { "User-Agent": userAgent(), "Api-User-Agent": userAgent() },
      cache: { key: `wiki:${parsed.project}:${parsed.title}:${compact(end)}`, ttlSeconds: 12 * 3600 },
      ...options,
    });
    return weeklyAverages(data.items ?? []);
  } catch (error) {
    if (error instanceof ConnectorError && error.status === 404) throw new ConnectorError("Article introuvable sur Wikipédia ou sans consultations.", 404);
    throw error;
  }
}
