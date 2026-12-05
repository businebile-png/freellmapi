/**
 * CSV imports: products, metric points and competitor offers. Each import is
 * recorded as a job with its rejected rows; scores of the affected products
 * are recalculated afterwards.
 */
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/database/client";
import { dataSources, importJobs, products } from "@/database/schema";
import {
  CSV_LIMITS,
  parseCsvText,
  validateMetricRows,
  validateOfferRows,
  validateProductRows,
  type RowError,
} from "@/features/import/csv-import";
import { audit } from "@/services/audit";
import { addOffer, AccessError, canEdit, findOrCreateCompetitor, getUsableSource, NotFoundError, type Actor, type MetricPoint } from "@/services/catalog";
import { recordMetrics, saveNewProduct } from "@/services/data-entry";
import { recomputeScore } from "@/services/scoring";

export type ImportKind = "products" | "metrics" | "offers";

export const IMPORT_KIND_LABELS: Record<ImportKind, string> = {
  products: "Produits",
  metrics: "Relevés d’indicateurs",
  offers: "Offres concurrentes",
};

export type ImportResult = {
  jobId: string;
  status: "succeeded" | "partial" | "failed";
  rowsTotal: number;
  rowsImported: number;
  rowsRejected: number;
  errors: RowError[];
};

const errorMessage = (error: unknown) =>
  error instanceof AccessError || error instanceof NotFoundError
    ? error.message
    : error instanceof Error && error.name === "ZodError"
      ? "Valeurs invalides."
      : "Erreur inattendue sur cette ligne.";

/** Products the actor may write to, indexed by slug and by lower-case name. */
async function editableProductIndex(actor: Actor, isDemo: boolean) {
  const rows = await db
    .select({ id: products.id, slug: products.slug, name: products.name, ownerId: products.ownerId })
    .from(products)
    .where(and(eq(products.isDemo, isDemo), or(eq(products.ownerId, actor.id), actor.role === "admin" ? isNull(products.ownerId) : undefined)));
  const bySlug = new Map<string, (typeof rows)[number]>();
  const byName = new Map<string, (typeof rows)[number][]>();
  for (const r of rows) {
    if (!canEdit(actor, r.ownerId)) continue;
    bySlug.set(r.slug, r);
    const key = r.name.trim().toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), r]);
  }
  return (reference: string): { product?: (typeof rows)[number]; error?: string } => {
    const bySlugHit = bySlug.get(reference.trim());
    if (bySlugHit) return { product: bySlugHit };
    const hits = byName.get(reference.trim().toLowerCase()) ?? [];
    if (hits.length === 1) return { product: hits[0] };
    if (hits.length > 1) return { error: `Plusieurs produits s’appellent « ${reference} » : utilisez leur identifiant.` };
    return { error: `Produit « ${reference} » introuvable parmi les produits que vous pouvez modifier.` };
  };
}

async function finish(actor: Actor, kind: ImportKind, fileName: string, rowsTotal: number, rowsImported: number, errors: RowError[]): Promise<ImportResult> {
  const rowsRejected = Math.max(0, rowsTotal - rowsImported);
  const status = rowsImported === 0 ? "failed" : rowsRejected > 0 ? "partial" : "succeeded";
  const kept = errors.slice(0, CSV_LIMITS.maxErrorsKept);
  const [job] = await db
    .insert(importJobs)
    .values({ userId: actor.id, kind, fileName: fileName.slice(0, 200), status, rowsTotal, rowsImported, rowsRejected, errors: kept })
    .returning({ id: importJobs.id });
  await audit(actor, "import.completed", { type: "import_job", id: job.id }, { kind, status, rowsTotal, rowsImported, rowsRejected });
  return { jobId: job.id, status, rowsTotal, rowsImported, rowsRejected, errors: kept };
}

export async function importCsv(
  actor: Actor,
  kind: ImportKind,
  file: { name: string; text: string },
  options: { sourceId?: string; catalog?: boolean } = {},
): Promise<ImportResult> {
  if (Buffer.byteLength(file.text, "utf8") > CSV_LIMITS.maxBytes) {
    return finish(actor, kind, file.name, 0, 0, [{ row: 0, message: "Fichier trop volumineux (1 Mo au maximum)." }]);
  }
  const parsed = parseCsvText(file.text);
  if (parsed.rows.length > CSV_LIMITS.maxRows) {
    return finish(actor, kind, file.name, parsed.rows.length, 0, [{ row: 0, message: `Trop de lignes (${CSV_LIMITS.maxRows} au maximum).` }]);
  }
  if (parsed.rows.length === 0) {
    return finish(actor, kind, file.name, 0, 0, parsed.errors.length ? parsed.errors : [{ row: 0, message: "Aucune ligne de données trouvée." }]);
  }
  const errors: RowError[] = [...parsed.errors];

  if (kind === "products") {
    if (options.catalog && actor.role !== "admin") throw new AccessError("Seul un administrateur alimente le catalogue partagé.");
    const { valid, errors: invalid } = validateProductRows(parsed.rows);
    errors.push(...invalid);
    let imported = 0;
    for (const row of valid) {
      try {
        await saveNewProduct(
          actor,
          { name: row.name, category: row.category, description: row.description, searchQuery: row.searchQuery, wikipediaArticle: row.wikipediaArticle, riskFlags: row.riskFlags },
          { catalog: options.catalog },
        );
        imported += 1;
      } catch (error) {
        errors.push({ row: row.row, message: errorMessage(error) });
      }
    }
    return finish(actor, kind, file.name, parsed.rows.length, imported, errors);
  }

  if (!options.sourceId) throw new AccessError("Choisissez la source des données importées.");
  // The source decides whether the rows are demo or real data.
  const [sourceRow] = await db.select({ isDemo: dataSources.isDemo }).from(dataSources).where(eq(dataSources.id, options.sourceId));
  if (!sourceRow) throw new NotFoundError("Source introuvable.");
  const source = await getUsableSource(actor, options.sourceId, sourceRow.isDemo);
  const resolve = await editableProductIndex(actor, source.isDemo);

  if (kind === "metrics") {
    const { valid, errors: invalid } = validateMetricRows(parsed.rows);
    errors.push(...invalid);
    const byProduct = new Map<string, { points: MetricPoint[]; rows: number[] }>();
    for (const row of valid) {
      const hit = resolve(row.product);
      if (!hit.product) {
        errors.push({ row: row.row, message: hit.error! });
        continue;
      }
      const entry = byProduct.get(hit.product.id) ?? { points: [], rows: [] };
      entry.points.push({ metric: row.metric, value: row.value, currency: row.currency, observedOn: row.observedOn });
      entry.rows.push(row.row);
      byProduct.set(hit.product.id, entry);
    }
    let imported = 0;
    for (const [productId, entry] of byProduct) {
      try {
        await recordMetrics(actor, productId, source.id, entry.points);
        imported += entry.rows.length;
      } catch (error) {
        for (const row of entry.rows) errors.push({ row, message: errorMessage(error) });
      }
    }
    return finish(actor, kind, file.name, parsed.rows.length, imported, errors);
  }

  const { valid, errors: invalid } = validateOfferRows(parsed.rows);
  errors.push(...invalid);
  let imported = 0;
  const touched = new Set<string>();
  for (const row of valid) {
    const hit = resolve(row.product);
    if (!hit.product) {
      errors.push({ row: row.row, message: hit.error! });
      continue;
    }
    try {
      const competitor = await findOrCreateCompetitor(actor, row.competitor, hit.product.ownerId, source.isDemo);
      await addOffer(actor, {
        productId: hit.product.id,
        competitorId: competitor.id,
        sourceId: source.id,
        title: row.title,
        url: row.url,
        priceCents: row.priceCents,
        currency: row.currency,
        rating: row.rating,
        reviewCount: row.reviewCount,
        observedOn: row.observedOn,
      });
      touched.add(hit.product.id);
      imported += 1;
    } catch (error) {
      errors.push({ row: row.row, message: errorMessage(error) });
    }
  }
  for (const productId of touched) await recomputeScore(productId);
  return finish(actor, kind, file.name, parsed.rows.length, imported, errors);
}

export async function listImportJobs(userId: string, limit = 20) {
  return db.select().from(importJobs).where(eq(importJobs.userId, userId)).orderBy(desc(importJobs.createdAt)).limit(limit);
}

/** Example files offered for download on the import page. */
export const CSV_TEMPLATES: Record<ImportKind, { fileName: string; content: string }> = {
  products: {
    fileName: "modele-produits.csv",
    content: [
      "nom;categorie;description;requete;article_wikipedia;risques",
      "Gourde isotherme 750 ml;Sport et plein air;Bouteille inox double paroi;gourde isotherme;fr:Gourde;",
      "Lampe frontale rechargeable;Sport et plein air;;lampe frontale;fr:Lampe frontale;fragile",
    ].join("\r\n"),
  },
  metrics: {
    fileName: "modele-releves.csv",
    content: [
      "produit;indicateur;valeur;devise;date",
      "Gourde isotherme 750 ml;interet_recherche;54;;2026-11-02",
      "Gourde isotherme 750 ml;prix;24,90;EUR;2026-11-02",
    ].join("\r\n"),
  },
  offers: {
    fileName: "modele-offres.csv",
    content: [
      "produit;concurrent;titre;lien;prix;devise;note;avis;date",
      "Gourde isotherme 750 ml;Boutique exemple;Gourde inox 750 ml;https://exemple.fr/gourde;22,50;EUR;4,4;128;2026-11-02",
    ].join("\r\n"),
  },
};
