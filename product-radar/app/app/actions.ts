"use server";

/**
 * Server actions of the application. Each one checks the session and the
 * Premium access on the server; the UI hiding a button is never relied upon.
 */
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { RISK_FLAGS, METRIC_KINDS, type MetricKind, type RiskFlag } from "@/database/schema";
import { field, failure, optionalNumber, success, toActionError, type ActionResult } from "@/lib/action-result";
import { isoDay } from "@/lib/format";
import { roleOf, requirePremium, requireUser } from "@/lib/session";
import {
  addWatchComment,
  addToWatchlist,
  clearViewHistory,
  deleteComparison,
  moveWatchItem,
  removeFromWatchlist,
  saveComparison,
  toggleFavorite,
  updateWatchNote,
} from "@/services/library";
import {
  createRule,
  deleteAlert,
  deleteRule,
  markAlertsRead,
  setRuleEnabled,
  updatePreferences,
} from "@/services/alerts";
import { runAnalysis } from "@/services/analyst";
import {
  createCompetitor,
  createSource,
  deleteProduct,
  deleteSource,
  findOrCreateCompetitor,
  getProductForEdit,
  getVisibleProductsByIds,
  manualSourceFor,
  type Actor,
} from "@/services/catalog";
import { refreshProduct } from "@/services/connectors";
import { recordMetrics, recordOffer, removeCompetitor, removeMetric, removeOffer, saveNewProduct, saveProductChanges } from "@/services/data-entry";
import { importCsv, type ImportKind } from "@/services/imports";
import { enforceRateLimit } from "@/services/rate-limit";

async function premiumActor(): Promise<Actor> {
  const { user } = await requirePremium();
  return { id: user.id, role: roleOf(user) };
}

function productInput(form: FormData) {
  const riskFlags = form.getAll("riskFlags").filter((v): v is RiskFlag => typeof v === "string" && (RISK_FLAGS as readonly string[]).includes(v));
  return {
    name: field(form, "name"),
    category: field(form, "category"),
    description: field(form, "description"),
    searchQuery: field(form, "searchQuery"),
    wikipediaArticle: field(form, "wikipediaArticle"),
    riskFlags,
  };
}

/* -------------------------------------------------------------- products -- */

export async function createProductAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  let slug: string;
  try {
    const actor = await premiumActor();
    const catalog = form.get("catalog") === "on" && actor.role === "admin";
    const product = await saveNewProduct(actor, productInput(form), { catalog });
    slug = product.slug;
  } catch (error) {
    return toActionError(error);
  }
  redirect(`/app/produits/${slug}?cree=1`);
}

export async function updateProductAction(productId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  let slug: string;
  try {
    const actor = await premiumActor();
    const product = await saveProductChanges(actor, productId, productInput(form));
    slug = product.slug;
  } catch (error) {
    return toActionError(error);
  }
  redirect(`/app/produits/${slug}?modifie=1`);
}

export async function deleteProductAction(form: FormData): Promise<void> {
  const actor = await premiumActor();
  await deleteProduct(actor, field(form, "productId"));
  redirect("/app/produits?supprime=1");
}

/* ---------------------------------------------------------- data points -- */

export async function addMetricAction(productId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await premiumActor();
    const metric = field(form, "metric") as MetricKind;
    if (!(METRIC_KINDS as readonly string[]).includes(metric)) return failure("Choisissez un indicateur.");
    const raw = optionalNumber(form, "value");
    if (raw === null || Number.isNaN(raw) || raw < 0) return failure("Saisissez une valeur positive.", { value: "Valeur invalide." });
    if ((metric === "search_interest" || metric === "demand_index") && raw > 100) return failure("Cet indicateur s’exprime sur 100.");
    if (metric === "rating" && raw > 5) return failure("Une note s’exprime sur 5.");
    const observedOn = field(form, "observedOn");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(observedOn) || observedOn > isoDay(new Date())) return failure("Date invalide ou future.", { observedOn: "Date invalide." });
    const sourceId = field(form, "sourceId") || (await manualSourceFor(actor)).id;
    const currency = metric === "price" ? (field(form, "currency") || "EUR").toUpperCase() : null;
    await recordMetrics(actor, productId, sourceId, [{ metric, value: metric === "price" ? Math.round(raw * 100) : raw, currency, observedOn }]);
    refresh();
    return success("Relevé enregistré. Le score a été recalculé.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteMetricAction(form: FormData): Promise<void> {
  const actor = await premiumActor();
  await removeMetric(actor, field(form, "pointId"));
  refresh();
}

export async function addOfferAction(productId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await premiumActor();
    const product = await getProductForEdit(actor, productId);
    const competitorName = field(form, "competitor");
    if (!competitorName) return failure("Indiquez le nom du concurrent.", { competitor: "Nom requis." });
    const competitor = await findOrCreateCompetitor(actor, competitorName, product.ownerId, product.isDemo);
    const price = optionalNumber(form, "price");
    const rating = optionalNumber(form, "rating");
    const reviews = optionalNumber(form, "reviews");
    if ([price, rating, reviews].some((v) => Number.isNaN(v))) return failure("Vérifiez les nombres saisis.");
    const sourceId = field(form, "sourceId") || (await manualSourceFor(actor)).id;
    await recordOffer(actor, {
      productId,
      competitorId: competitor.id,
      sourceId,
      title: field(form, "title") || competitorName,
      url: field(form, "url"),
      priceCents: price === null ? null : Math.round(price * 100),
      currency: (field(form, "currency") || "EUR").toUpperCase(),
      rating,
      reviewCount: reviews === null ? null : Math.round(reviews),
      observedOn: field(form, "observedOn") || isoDay(new Date()),
    });
    refresh();
    return success("Offre enregistrée. Le score a été recalculé.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteOfferAction(form: FormData): Promise<void> {
  const actor = await premiumActor();
  await removeOffer(actor, field(form, "offerId"));
  refresh();
}

export async function refreshConnectorsAction(productId: string, _: ActionResult): Promise<ActionResult> {
  try {
    const actor = await premiumActor();
    const product = await getProductForEdit(actor, productId);
    if (product.isDemo) return failure("Les connecteurs ne s’appliquent pas aux données de démonstration.");
    await enforceRateLimit(`connectors:${actor.id}`, 10, 3600, "Limite de 10 actualisations par heure atteinte.");
    const outcomes = await refreshProduct(product);
    refresh();
    if (outcomes.length === 0) return failure("Aucun connecteur applicable : renseignez un article Wikipédia ou une requête de recherche.");
    const parts = outcomes.map((o) =>
      o.status === "ok" ? `${o.connector === "wikipedia_pageviews" ? "Wikipédia" : "eBay"} : ${o.points} relevé(s)` : `${o.connector === "wikipedia_pageviews" ? "Wikipédia" : "eBay"} : ${o.message}`,
    );
    return { ok: outcomes.some((o) => o.status === "ok"), message: parts.join(". ") + "." };
  } catch (error) {
    return toActionError(error);
  }
}

/* ------------------------------------------------------------- library -- */

export async function toggleFavoriteAction(form: FormData): Promise<void> {
  const actor = await premiumActor();
  await toggleFavorite(actor.id, field(form, "productId"));
  refresh();
}

export async function watchAction(form: FormData): Promise<void> {
  const actor = await premiumActor();
  const productId = field(form, "productId");
  if (field(form, "op") === "remove") await removeFromWatchlist(actor.id, productId);
  else await addToWatchlist(actor.id, productId, field(form, "note") || undefined);
  refresh();
}

export async function moveWatchAction(form: FormData): Promise<void> {
  const actor = await premiumActor();
  await moveWatchItem(actor.id, field(form, "productId"), field(form, "direction") === "up" ? "up" : "down");
  refresh();
}

export async function watchNoteAction(productId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await premiumActor();
    await updateWatchNote(actor.id, productId, field(form, "note"));
    refresh();
    return success("Note enregistrée.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function watchCommentAction(productId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await premiumActor();
    await addWatchComment(actor.id, productId, field(form, "comment"));
    refresh();
    return success("Commentaire ajouté à l’historique.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function saveComparisonAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await premiumActor();
    const productIds = field(form, "ids").split(",").filter(Boolean);
    await saveComparison(actor.id, { name: field(form, "name"), productIds });
    refresh();
    return success("Comparatif enregistré.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteComparisonAction(form: FormData): Promise<void> {
  const actor = await premiumActor();
  await deleteComparison(actor.id, field(form, "comparisonId"));
  refresh();
}

export async function clearHistoryAction(): Promise<void> {
  const actor = await premiumActor();
  await clearViewHistory(actor.id);
  refresh();
}

/* ------------------------------------------------------------- analyst -- */

export async function runAnalysisAction(productId: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const { user } = await requirePremium();
    const [product] = await getVisibleProductsByIds(user.id, [productId]);
    if (!product) return failure("Produit introuvable.");
    const analysis = await runAnalysis(user.id, productId, { generative: form.get("generative") === "on" });
    refresh();
    return success(analysis.mode === "generative" ? "Analyse rédigée et vérifiée." : "Analyse calculée à partir des données.");
  } catch (error) {
    return toActionError(error);
  }
}

/* -------------------------------------------------------------- alerts -- */

export async function markAlertReadAction(form: FormData): Promise<void> {
  const user = await requireUser();
  await markAlertsRead(user.id, field(form, "alertId") || undefined);
  refresh();
}

export async function deleteAlertAction(form: FormData): Promise<void> {
  const user = await requireUser();
  await deleteAlert(user.id, field(form, "alertId"));
  refresh();
}

export async function createRuleAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await premiumActor();
    const kind = field(form, "kind") as "score_above" | "score_below" | "trend_change" | "price_change";
    const threshold = optionalNumber(form, "threshold");
    await createRule(actor.id, {
      kind,
      productId: field(form, "productId") || null,
      threshold: threshold === null || Number.isNaN(threshold) ? null : threshold,
    });
    refresh();
    return success("Règle d’alerte créée.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function toggleRuleAction(form: FormData): Promise<void> {
  const actor = await premiumActor();
  await setRuleEnabled(actor.id, field(form, "ruleId"), field(form, "enabled") === "true");
  refresh();
}

export async function deleteRuleAction(form: FormData): Promise<void> {
  const actor = await premiumActor();
  await deleteRule(actor.id, field(form, "ruleId"));
  refresh();
}

export async function updatePreferencesAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await updatePreferences(user.id, {
      score: form.get("score") === "on",
      trend: form.get("trend") === "on",
      price: form.get("price") === "on",
      newData: form.get("newData") === "on",
      // Access notices (activation, expiry) are service messages: always shown.
      billing: true,
    });
    refresh();
    return success("Préférences enregistrées.");
  } catch (error) {
    return toActionError(error);
  }
}

/* ----------------------------------------------------- sources, imports -- */

export async function createSourceAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await premiumActor();
    await createSource(
      actor,
      {
        name: field(form, "name"),
        kind: field(form, "kind") as "api" | "csv" | "manual" | "public",
        url: field(form, "url"),
        termsUrl: field(form, "termsUrl"),
        termsNotes: field(form, "termsNotes"),
        reliability: Number(field(form, "reliability") || 3),
      },
      { catalog: form.get("catalog") === "on" && actor.role === "admin" },
    );
    refresh();
    return success("Source ajoutée.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteSourceAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await premiumActor();
    await deleteSource(actor, field(form, "sourceId"));
    refresh();
    return success("Source supprimée.");
  } catch (error) {
    return toActionError(error);
  }
}

const importKindSchema = z.enum(["products", "metrics", "offers"]);

export async function importCsvAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await premiumActor();
    const kind = importKindSchema.parse(field(form, "kind")) as ImportKind;
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return failure("Choisissez un fichier CSV.", { file: "Fichier requis." });
    if (file.size > 1_000_000) return failure("Fichier trop volumineux (1 Mo au maximum).");
    if (!/\.(csv|txt)$/i.test(file.name)) return failure("Format attendu : fichier .csv.");
    await enforceRateLimit(`import:${actor.id}`, 30, 3600, "Limite de 30 imports par heure atteinte.");
    const text = await file.text();
    const result = await importCsv(actor, kind, { name: file.name, text }, { sourceId: field(form, "sourceId") || undefined, catalog: form.get("catalog") === "on" && actor.role === "admin" });
    refresh();
    const summary = `${result.rowsImported} ligne(s) importée(s) sur ${result.rowsTotal}${result.rowsRejected ? `, ${result.rowsRejected} rejetée(s) : détail dans l’historique des imports` : ""}.`;
    return { ok: result.status !== "failed", message: result.status === "failed" ? `Import refusé. ${result.errors[0]?.message ?? summary}` : summary };
  } catch (error) {
    return toActionError(error);
  }
}

export async function createCompetitorAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const actor = await premiumActor();
    await createCompetitor(actor, { name: field(form, "name"), website: field(form, "website"), notes: field(form, "notes") });
    refresh();
    return success("Concurrent ajouté.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteCompetitorAction(form: FormData): Promise<void> {
  const actor = await premiumActor();
  await removeCompetitor(actor, field(form, "competitorId"));
  redirect("/app/concurrence?supprime=1");
}
