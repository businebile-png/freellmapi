/**
 * CSV parsing and validation for the three import formats (products, metric
 * series, competitor offers). Pure functions: the services decide where rows
 * are written. Errors are reported per line, in French, and never stop the
 * validation of the other lines.
 */
import Papa from "papaparse";
import { z } from "zod";
import { METRIC_KINDS, RISK_FLAGS, type MetricKind, type RiskFlag } from "@/database/schema";

export const CSV_LIMITS = { maxBytes: 1_000_000, maxRows: 5_000, maxErrorsKept: 100 } as const;

export type RowError = { row: number; message: string };

const HEADER_ALIASES: Record<string, string> = {
  nom: "name",
  produit: "product",
  categorie: "category",
  description: "description",
  requete: "search_query",
  requete_recherche: "search_query",
  article_wikipedia: "wikipedia_article",
  risques: "risk_flags",
  metrique: "metric",
  indicateur: "metric",
  valeur: "value",
  devise: "currency",
  concurrent: "competitor",
  titre: "title",
  lien: "url",
  prix: "price",
  note: "rating",
  avis: "reviews",
  nombre_avis: "reviews",
};

const METRIC_ALIASES: Record<string, MetricKind> = {
  interet_recherche: "search_interest",
  indice_demande: "demand_index",
  consultations_wikipedia: "wiki_pageviews",
  volume_presse: "news_volume",
  prix: "price",
  nombre_avis: "review_count",
  note: "rating",
  nombre_vendeurs: "seller_count",
  nombre_annonces: "listing_count",
};

const RISK_ALIASES: Record<string, RiskFlag> = {
  reglemente: "regulated",
  fragile: "fragile",
  propriete_intellectuelle: "ip_sensitive",
  saisonnier: "seasonal",
  volumineux: "bulky",
};

export function normalizeKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

export function parseCsvText(text: string): { rows: Record<string, string>[]; errors: RowError[] } {
  const errors: RowError[] = [];
  if (Buffer.byteLength(text, "utf8") > CSV_LIMITS.maxBytes) {
    return { rows: [], errors: [{ row: 0, message: "Fichier trop volumineux (1 Mo au maximum)." }] };
  }
  const result = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", ";", "\t"],
    transformHeader: (header) => {
      const key = normalizeKey(header);
      return HEADER_ALIASES[key] ?? key;
    },
    transform: (value) => value.trim(),
  });
  for (const error of result.errors.slice(0, 10)) {
    errors.push({ row: (error.row ?? 0) + 2, message: `Ligne illisible : ${error.message}` });
  }
  if (result.data.length > CSV_LIMITS.maxRows) {
    return { rows: [], errors: [{ row: 0, message: `Trop de lignes (${CSV_LIMITS.maxRows} au maximum).` }] };
  }
  return { rows: result.data, errors };
}

/** "1 234,56", "1234.56" or "12" -> number; empty -> null; garbage -> NaN. */
export function parseNumberFr(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const cleaned = value.replace(/[\s  €$]/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return Number.NaN;
  return Number(cleaned);
}

/** Accepts YYYY-MM-DD or DD/MM/YYYY; rejects impossible and future dates. */
export function parseDateFlexible(value: string | undefined, today = new Date()): string | null {
  if (!value) return null;
  let iso: string | null = null;
  const fr = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) iso = value;
  else if (fr) iso = `${fr[3]}-${fr[2].padStart(2, "0")}-${fr[1].padStart(2, "0")}`;
  if (!iso) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  if (date.getTime() > today.getTime() + 86_400_000) return null;
  return iso;
}

export function parseMetric(value: string | undefined): MetricKind | null {
  if (!value) return null;
  const key = normalizeKey(value);
  if ((METRIC_KINDS as readonly string[]).includes(key)) return key as MetricKind;
  return METRIC_ALIASES[key] ?? null;
}

export function parseRiskFlags(value: string | undefined): { flags: RiskFlag[]; unknown: string[] } {
  if (!value) return { flags: [], unknown: [] };
  const flags = new Set<RiskFlag>();
  const unknown: string[] = [];
  for (const part of value.split(/[|,]/).map((p) => normalizeKey(p)).filter(Boolean)) {
    if ((RISK_FLAGS as readonly string[]).includes(part)) flags.add(part as RiskFlag);
    else if (RISK_ALIASES[part]) flags.add(RISK_ALIASES[part]);
    else unknown.push(part);
  }
  return { flags: [...flags], unknown };
}

const optionalUrl = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => v === undefined || /^https?:\/\//i.test(v), "Lien invalide : il doit commencer par http:// ou https://.");

export type ProductRow = {
  name: string;
  category: string;
  description?: string;
  searchQuery?: string;
  wikipediaArticle?: string;
  riskFlags: RiskFlag[];
};

export type MetricRow = { product: string; metric: MetricKind; value: number; currency: string | null; observedOn: string };

export type OfferRow = {
  product: string;
  competitor: string;
  title: string;
  url?: string;
  priceCents: number | null;
  currency: string;
  rating: number | null;
  reviewCount: number | null;
  observedOn: string;
};

type Validated<T> = { valid: (T & { row: number })[]; errors: RowError[] };

function push(errors: RowError[], row: number, message: string) {
  if (errors.length < CSV_LIMITS.maxErrorsKept) errors.push({ row, message });
}

export function validateProductRows(rows: Record<string, string>[]): Validated<ProductRow> {
  const out: Validated<ProductRow> = { valid: [], errors: [] };
  rows.forEach((r, index) => {
    const row = index + 2;
    if (!r.name || r.name.length > 160) return push(out.errors, row, "Nom manquant ou trop long (160 caractères au maximum).");
    if (!r.category || r.category.length > 80) return push(out.errors, row, "Catégorie manquante ou trop longue (80 caractères au maximum).");
    const { flags, unknown } = parseRiskFlags(r.risk_flags);
    if (unknown.length > 0) return push(out.errors, row, `Risque inconnu : ${unknown.join(", ")}.`);
    if (r.wikipedia_article && !/^[a-z]{2,3}:.{1,200}$/.test(r.wikipedia_article)) {
      return push(out.errors, row, "Article Wikipédia attendu sous la forme langue:Titre, par exemple fr:Gourde.");
    }
    out.valid.push({
      row,
      name: r.name,
      category: r.category,
      description: r.description?.slice(0, 2000) || undefined,
      searchQuery: r.search_query?.slice(0, 200) || undefined,
      wikipediaArticle: r.wikipedia_article || undefined,
      riskFlags: flags,
    });
  });
  return out;
}

export function validateMetricRows(rows: Record<string, string>[], today = new Date()): Validated<MetricRow> {
  const out: Validated<MetricRow> = { valid: [], errors: [] };
  rows.forEach((r, index) => {
    const row = index + 2;
    if (!r.product) return push(out.errors, row, "Produit manquant (nom ou identifiant).");
    const metric = parseMetric(r.metric);
    if (!metric) return push(out.errors, row, `Indicateur inconnu : « ${r.metric ?? ""} ».`);
    const value = parseNumberFr(r.value);
    if (value === null || Number.isNaN(value)) return push(out.errors, row, "Valeur numérique manquante ou invalide.");
    const observedOn = parseDateFlexible(r.date, today);
    if (!observedOn) return push(out.errors, row, "Date invalide ou future (formats acceptés : AAAA-MM-JJ ou JJ/MM/AAAA).");
    if (value < 0) return push(out.errors, row, "Valeur négative refusée.");
    if ((metric === "search_interest" || metric === "demand_index") && value > 100) {
      return push(out.errors, row, "L’intérêt de recherche et l’indice de demande s’expriment sur 100.");
    }
    if (metric === "rating" && value > 5) return push(out.errors, row, "Une note s’exprime sur 5.");
    const currency = metric === "price" ? (r.currency || "EUR").toUpperCase() : null;
    if (currency && !/^[A-Z]{3}$/.test(currency)) return push(out.errors, row, "Devise invalide (code à 3 lettres, par exemple EUR).");
    out.valid.push({ row, product: r.product, metric, value: metric === "price" ? Math.round(value * 100) : value, currency, observedOn });
  });
  return out;
}

export function validateOfferRows(rows: Record<string, string>[], today = new Date()): Validated<OfferRow> {
  const out: Validated<OfferRow> = { valid: [], errors: [] };
  rows.forEach((r, index) => {
    const row = index + 2;
    if (!r.product) return push(out.errors, row, "Produit manquant.");
    if (!r.competitor || r.competitor.length > 120) return push(out.errors, row, "Concurrent manquant ou nom trop long.");
    const url = optionalUrl.safeParse(r.url);
    if (!url.success) return push(out.errors, row, url.error.issues[0].message);
    const price = parseNumberFr(r.price);
    const rating = parseNumberFr(r.rating);
    const reviews = parseNumberFr(r.reviews);
    if (Number.isNaN(price) || (price !== null && price < 0)) return push(out.errors, row, "Prix invalide.");
    if (Number.isNaN(rating) || (rating !== null && (rating < 0 || rating > 5))) return push(out.errors, row, "Note invalide (entre 0 et 5).");
    if (Number.isNaN(reviews) || (reviews !== null && (reviews < 0 || !Number.isInteger(reviews)))) return push(out.errors, row, "Nombre d’avis invalide.");
    const observedOn = parseDateFlexible(r.date, today);
    if (!observedOn) return push(out.errors, row, "Date invalide ou future.");
    const currency = (r.currency || "EUR").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) return push(out.errors, row, "Devise invalide.");
    out.valid.push({
      row,
      product: r.product,
      competitor: r.competitor,
      title: (r.title || r.competitor).slice(0, 200),
      url: url.data,
      priceCents: price === null ? null : Math.round(price * 100),
      currency,
      rating,
      reviewCount: reviews,
      observedOn,
    });
  });
  return out;
}

/** Neutralises spreadsheet formulas in exported cells (CSV injection). */
export function csvSafeCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

/** Semicolon-separated, as French spreadsheet software expects. */
export function toCsv(headers: string[], rows: unknown[][]): string {
  return Papa.unparse({ fields: headers, data: rows.map((r) => r.map(csvSafeCell)) }, { quotes: true, delimiter: ";", newline: "\r\n" });
}
