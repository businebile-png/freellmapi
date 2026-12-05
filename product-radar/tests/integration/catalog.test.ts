import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/database/client";
import { alerts, scoreSnapshots } from "@/database/schema";
import { isoDay } from "@/lib/format";
import { createRule } from "@/services/alerts";
import { runAnalysis } from "@/services/analyst";
import {
  AccessError,
  createSource,
  getVisibleProduct,
  listProducts,
  manualSourceFor,
  type Actor,
} from "@/services/catalog";
import { recordMetrics, saveNewProduct } from "@/services/data-entry";
import { purgeDemoData, seedDemoData } from "@/services/demo";
import { importCsv } from "@/services/imports";
import { addToWatchlist, addWatchComment, listWatchlist, moveWatchItem, saveComparison, toggleFavorite, watchHistory } from "@/services/library";
import { recomputeScore } from "@/services/scoring";
import { createUser, DAY, hasTestDatabase, resetDatabase } from "../support/db";

const weeklySeries = (weeks: number, start: number, step: number) =>
  Array.from({ length: weeks }, (_, i) => ({
    metric: "search_interest" as const,
    value: Math.max(1, Math.min(100, start + step * i)),
    currency: null,
    observedOn: isoDay(new Date(Date.now() - (weeks - 1 - i) * 7 * DAY - DAY)),
  }));

describe.skipIf(!hasTestDatabase)("catalogue, scoring and library (PostgreSQL)", () => {
  let owner: Actor;
  let other: Actor;

  beforeEach(async () => {
    await resetDatabase();
    owner = await createUser();
    other = await createUser();
  });

  it("keeps private products private and recalculates the score on every data change", async () => {
    const product = await saveNewProduct(owner, { name: "Gourde test", category: "Sport" });
    expect(await getVisibleProduct(other.id, product.slug)).toBeNull();
    expect(await getVisibleProduct(owner.id, product.slug)).not.toBeNull();

    const source = await manualSourceFor(owner);
    await recordMetrics(owner, product.id, source.id, weeklySeries(12, 30, 4));
    const snapshots = await db.select().from(scoreSnapshots).where(eq(scoreSnapshots.productId, product.id));
    expect(snapshots.length).toBe(2);
    const latest = snapshots.sort((a, b) => b.computedAt.getTime() - a.computedAt.getTime())[0];
    expect(latest.trendStatus).toBe("growing");

    const again = await recomputeScore(product.id);
    expect(again.changed).toBe(false);
    await expect(recordMetrics(other, product.id, source.id, weeklySeries(2, 10, 1))).rejects.toBeInstanceOf(AccessError);
  });

  it("refuses to mix demo and real data", async () => {
    await seedDemoData(null);
    const demo = await listProducts(owner.id, { mode: "demo" });
    expect(demo.rows.length).toBe(12);
    expect(demo.rows.every((r) => r.isDemo)).toBe(true);
    expect((await listProducts(owner.id, { mode: "real" })).rows).toHaveLength(0);

    const real = await saveNewProduct(owner, { name: "Produit réel", category: "Maison" });
    await expect(saveComparison(owner.id, { name: "Mélange", productIds: [real.id, demo.rows[0].id] })).rejects.toThrow(/démonstration/);

    const demoSourceId = (await db.query.dataSources.findFirst({ where: (s, { eq: equal }) => equal(s.isDemo, true) }))!.id;
    await expect(recordMetrics(owner, real.id, demoSourceId, weeklySeries(2, 10, 1))).rejects.toBeInstanceOf(AccessError);

    expect(await purgeDemoData(null)).toBe(12);
    expect((await listProducts(owner.id, { mode: "demo" })).rows).toHaveLength(0);
  });

  it("imports CSV files row by row and reports rejected lines", async () => {
    const products = await importCsv(owner, "products", {
      name: "produits.csv",
      text: "nom;categorie;requete\nLampe frontale;Plein air;lampe frontale\n;Sans nom;\nTapis de yoga;Sport;",
    });
    expect(products).toMatchObject({ status: "partial", rowsTotal: 3, rowsImported: 2, rowsRejected: 1 });
    expect(products.errors[0].row).toBe(3);

    const source = await createSource(owner, { name: "Relevés boutique", kind: "csv", reliability: 3 });
    const lines = ["produit;indicateur;valeur;devise;date"];
    for (const point of weeklySeries(10, 40, -2)) lines.push(`Lampe frontale;interet_recherche;${point.value};;${point.observedOn}`);
    lines.push("Lampe frontale;prix;24,90;EUR;2026-01-15");
    lines.push("Produit inconnu;prix;10;EUR;2026-01-15");
    const metrics = await importCsv(owner, "metrics", { name: "releves.csv", text: lines.join("\n") }, { sourceId: source.id });
    expect(metrics.rowsImported).toBe(11);
    expect(metrics.errors.some((e) => /introuvable/.test(e.message))).toBe(true);

    const offers = await importCsv(
      owner,
      "offers",
      { name: "offres.csv", text: "produit;concurrent;titre;prix;note;avis;date\nLampe frontale;Boutique A;Lampe 300 lm;19,90;4,5;120;2026-01-10" },
      { sourceId: source.id },
    );
    expect(offers.status).toBe("succeeded");
    const listed = await listProducts(owner.id, { mode: "real" });
    expect(listed.rows.find((r) => r.name === "Lampe frontale")?.total).not.toBeNull();
  });

  it("raises in-app alerts for score rules", async () => {
    const product = await saveNewProduct(owner, { name: "Organiseur", category: "Bureau" });
    await createRule(owner.id, { kind: "score_above", productId: product.id, threshold: 1 });
    const source = await manualSourceFor(owner);
    await recordMetrics(owner, product.id, source.id, weeklySeries(12, 20, 5));
    const rows = await db.select().from(alerts).where(eq(alerts.userId, owner.id));
    expect(rows.some((a) => a.kind === "score_above")).toBe(true);
  });

  it("keeps a watchlist with order, comments and history", async () => {
    const a = await saveNewProduct(owner, { name: "Produit A", category: "Test" });
    const b = await saveNewProduct(owner, { name: "Produit B", category: "Test" });
    expect(await toggleFavorite(owner.id, a.id)).toBe(true);
    expect(await toggleFavorite(owner.id, a.id)).toBe(false);
    await addToWatchlist(owner.id, a.id, "À surveiller");
    await addToWatchlist(owner.id, b.id);
    await moveWatchItem(owner.id, b.id, "up");
    expect((await listWatchlist(owner.id)).map((w) => w.name)).toEqual(["Produit B", "Produit A"]);
    await addWatchComment(owner.id, a.id, "Prix concurrent en baisse");
    const history = await watchHistory(owner.id, a.id);
    expect(history.map((h) => h.kind)).toEqual(expect.arrayContaining(["added", "comment"]));
    await expect(addToWatchlist(other.id, a.id)).rejects.toThrow(/introuvable/);
  });

  it("produces an analysis that separates facts, estimates, hypotheses and recommendations without AI", async () => {
    const product = await saveNewProduct(owner, { name: "Brosse animaux", category: "Animaux" });
    const source = await manualSourceFor(owner);
    await recordMetrics(owner, product.id, source.id, weeklySeries(10, 30, 3));
    const analysis = await runAnalysis(owner.id, product.id, { generative: true });
    expect(analysis.mode).toBe("deterministic");
    expect(analysis.content.facts.length).toBeGreaterThan(0);
    expect(analysis.content.facts.every((f) => f.source && f.date)).toBe(true);
    expect(analysis.content.warnings.join(" ")).toContain("ne prédit pas de ventes");
  });
});
