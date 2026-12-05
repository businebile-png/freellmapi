/**
 * Write operations that change what a score depends on. Each one recalculates
 * the score right after the change, as required by the scoring rules.
 */
import { db } from "@/database/client";
import {
  addOffer,
  createProduct,
  deleteCompetitor,
  deleteMetricPoint,
  deleteOffer,
  getProductForEdit,
  latestPriceOf,
  updateProduct,
  upsertMetricPoints,
  type Actor,
  type MetricPoint,
  type ProductInput,
} from "@/services/catalog";
import { evaluatePriceAlerts } from "@/services/alerts";
import { recomputeScore } from "@/services/scoring";

export async function saveNewProduct(actor: Actor, input: ProductInput, options: { catalog?: boolean; isDemo?: boolean } = {}) {
  const product = await createProduct(actor, input, options);
  await recomputeScore(product.id);
  return product;
}

export async function saveProductChanges(actor: Actor, productId: string, input: ProductInput) {
  const product = await updateProduct(actor, productId, input);
  await recomputeScore(productId);
  return product;
}

export async function recordMetrics(actor: Actor, productId: string, sourceId: string, points: MetricPoint[]) {
  const product = await getProductForEdit(actor, productId);
  const before = await latestPriceOf(productId, product.isDemo);
  const result = await db.transaction((tx) => upsertMetricPoints(actor, productId, sourceId, points, tx));
  const after = await latestPriceOf(productId, product.isDemo);
  await recomputeScore(productId);
  await evaluatePriceAlerts(product, before, after);
  return result;
}

export async function removeMetric(actor: Actor, pointId: string) {
  const productId = await deleteMetricPoint(actor, pointId);
  await recomputeScore(productId);
}

export async function recordOffer(actor: Actor, input: Parameters<typeof addOffer>[1]) {
  const offer = await addOffer(actor, input);
  await recomputeScore(offer.productId);
  return offer;
}

export async function removeOffer(actor: Actor, offerId: string) {
  const productId = await deleteOffer(actor, offerId);
  await recomputeScore(productId);
}

export async function removeCompetitor(actor: Actor, competitorId: string) {
  const productIds = await deleteCompetitor(actor, competitorId);
  for (const id of productIds) await recomputeScore(id);
}
