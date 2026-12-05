/**
 * eBay Browse API (official, application token). Requires an eBay developer
 * account: EBAY_CLIENT_ID and EBAY_CLIENT_SECRET. Only aggregates are kept
 * (number of matching listings, median price of the first page); no listing
 * content is stored. Check the eBay API License Agreement before enabling it.
 */
import type { MetricPoint } from "@/services/catalog";
import { env } from "@/lib/env";
import { isoDay } from "@/lib/format";
import { ConnectorError, fetchJson, type FetchJsonOptions } from "@/services/connectors/http";

export const EBAY_SOURCE = {
  name: "eBay, annonces actives (API Browse)",
  kind: "api" as const,
  url: "https://developer.ebay.com/api-docs/buy/browse/overview.html",
  termsUrl: "https://developer.ebay.com/join/api-license-agreement",
  termsNotes:
    "API officielle eBay avec jeton d’application. Seuls des agrégats sont conservés (nombre d’annonces, prix médian de la première page). À vérifier avec le contrat de licence eBay avant activation.",
  reliability: 4,
};

type TokenResponse = { access_token: string; expires_in: number };
type SearchResponse = { total?: number; itemSummaries?: { price?: { value: string; currency: string } }[] };

let cachedToken: { value: string; expiresAt: number } | null = null;

export function ebayConfigured(): boolean {
  const e = env();
  return Boolean(e.EBAY_CLIENT_ID && e.EBAY_CLIENT_SECRET);
}

async function applicationToken(options: Pick<FetchJsonOptions, "fetchImpl" | "sleep">): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const e = env();
  if (!e.EBAY_CLIENT_ID || !e.EBAY_CLIENT_SECRET) throw new ConnectorError("Identifiants eBay absents.");
  const basic = Buffer.from(`${e.EBAY_CLIENT_ID}:${e.EBAY_CLIENT_SECRET}`).toString("base64");
  const token = await fetchJson<TokenResponse>("https://api.ebay.com/identity/v1/oauth2/token", {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", scope: "https://api.ebay.com/oauth/api_scope" }).toString(),
    retries: 1,
    ...options,
  });
  cachedToken = { value: token.access_token, expiresAt: Date.now() + token.expires_in * 1000 };
  return token.access_token;
}

export function resetEbayTokenCache() {
  cachedToken = null;
}

export function medianCents(items: SearchResponse["itemSummaries"], currency: string): number | null {
  const values = (items ?? [])
    .filter((i) => i.price && i.price.currency === currency)
    .map((i) => Math.round(Number(i.price!.value) * 100))
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  if (values.length === 0) return null;
  const mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid] : Math.round((values[mid - 1] + values[mid]) / 2);
}

export async function collectEbayListings(query: string, today: Date, options: Pick<FetchJsonOptions, "fetchImpl" | "sleep"> = {}): Promise<MetricPoint[]> {
  const marketplace = env().EBAY_MARKETPLACE_ID;
  const token = await applicationToken(options);
  const url = `https://api.ebay.com/buy/browse/v1/item_summary/search?${new URLSearchParams({ q: query, limit: "50" }).toString()}`;
  const data = await fetchJson<SearchResponse>(url, {
    headers: { Authorization: `Bearer ${token}`, "X-EBAY-C-MARKETPLACE-ID": marketplace },
    cache: { key: `ebay:${marketplace}:${query.toLowerCase()}:${isoDay(today)}`, ttlSeconds: 12 * 3600 },
    ...options,
  });
  const observedOn = isoDay(today);
  const points: MetricPoint[] = [];
  if (typeof data.total === "number") points.push({ metric: "listing_count", value: data.total, currency: null, observedOn });
  const median = medianCents(data.itemSummaries, "EUR");
  if (median !== null) points.push({ metric: "price", value: median, currency: "EUR", observedOn });
  return points;
}
