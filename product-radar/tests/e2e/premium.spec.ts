import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { db, frenchDate, newAdmin, newCustomer, normalize, recordPayment, runCron, travelAccessBack, uniqueId } from "./helpers";

const DAY = 86_400_000;

/**
 * One customer over a full access cycle: purchase checked by an admin,
 * activation for 30 days, daily use, stacked repurchase, end of access
 * without any charge, voluntary repurchase, then a recorded refund.
 * Time passes by shifting the stored access dates back in the e2e database.
 */
test.describe.serial("parcours client Premium sur 30 jours", () => {
  let customer: { context: BrowserContext; page: Page; email: string };
  let admin: { context: BrowserContext; page: Page };
  let productSlug = "";
  const repurchaseOrder = uniqueId("rachat");

  test.beforeAll(async ({ browser }) => {
    customer = await newCustomer(browser, "premium");
    admin = await newAdmin(browser);
  });

  test.afterAll(async () => {
    await customer?.context.close();
    await admin?.context.close();
  });

  test("avant tout paiement vérifié, aucun accès, même avec une fausse page de retour de paiement", async () => {
    const page = customer.page;
    await page.goto("/app/abonnement");
    await expect(page.getByText("Aucun accès Premium").first()).toBeVisible();
    await expect(page.getByText("Vente pas encore ouverte")).toBeVisible();
    await page.goto("/app/abonnement?paiement=ok&statut=paye&success=1&order=123");
    await expect(page.getByText("Aucun accès Premium").first()).toBeVisible();
    await page.goto("/app/produits/nouveau");
    await expect(page).toHaveURL(/\/app\/abonnement\?acces=premium/);
  });

  test("la commande vérifiée par l’administrateur ouvre 30 jours à partir de l’activation", async () => {
    const before = Date.now();
    const message = await recordPayment(admin.page, { email: customer.email });
    const expectedEnd = frenchDate(new Date(before + 30 * DAY));
    expect(message).toContain("Accès Premium ouvert jusqu’au");
    expect(message).toContain(expectedEnd);

    const page = customer.page;
    await page.goto("/app/abonnement");
    const text = normalize(await page.locator("main").innerText());
    expect(text).toContain("Actif");
    expect(text).toContain(expectedEnd);
    expect(text).toMatch(/(29|30) jour\(s\)/);
    expect(text).toContain("Aucun renouvellement automatique");
    expect(text).toContain("19,99 €");
    await page.goto("/app/alertes");
    await expect(page.getByText("Accès Premium activé")).toBeVisible();
  });

  test("le client crée une fiche, ajoute un relevé et le score est recalculé", async () => {
    const page = customer.page;
    await page.goto("/app/produits/nouveau");
    await page.getByLabel("Nom du produit").fill("Gourde test E2E");
    await page.getByLabel("Catégorie").fill("Sport");
    await page.getByRole("button", { name: "Créer la fiche" }).click();
    await page.waitForURL(/\/app\/produits\/[^/?]+\?cree=1/);
    productSlug = new URL(page.url()).pathname.split("/").pop() ?? "";
    await expect(page.getByText("Fiche créée.")).toBeVisible();

    const form = page.locator("form", { has: page.getByRole("button", { name: "Ajouter", exact: true }) });
    await form.getByLabel("Indicateur").selectOption("search_interest");
    await form.getByLabel("Valeur").fill("42");
    await form.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByText("Relevé enregistré. Le score a été recalculé.")).toBeVisible();
    await page.reload();
    const sheet = normalize(await page.locator("main").innerText());
    expect(sheet).toContain("Score Radar");
    expect(sheet).toMatch(/\d+ \/ 100/);
    expect(sheet).toContain("plafonné");
  });

  test("favoris, suivi et exports CSV et PDF", async () => {
    const page = customer.page;
    await page.goto(`/app/produits/${productSlug}`);
    await page.getByRole("button", { name: "Ajouter aux favoris" }).click();
    await expect(page.getByRole("button", { name: "Retirer des favoris" })).toBeVisible();
    await page.getByRole("button", { name: "Suivre ce produit" }).click();
    await expect(page.getByRole("button", { name: "Retirer du suivi" })).toBeVisible();
    await page.goto("/app/favoris");
    await expect(page.getByText("Gourde test E2E")).toBeVisible();
    await page.goto("/app/suivi");
    await expect(page.getByText("Gourde test E2E").first()).toBeVisible();

    const csv = await page.request.get("/api/exports/suivi");
    expect(csv.status()).toBe(200);
    expect(csv.headers()["content-type"]).toContain("text/csv");
    expect(csv.headers()["content-disposition"]).toContain("attachment");
    const bytes = await csv.body();
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(bytes.toString("utf8")).toContain("Gourde test E2E");

    await page.goto(`/app/produits/${productSlug}`);
    const pdfHref = await page.getByRole("link", { name: "Rapport PDF" }).getAttribute("href");
    const pdf = await page.request.get(pdfHref ?? "");
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  });

  test("le comparateur conclut sans jamais prédire de ventes", async () => {
    const page = customer.page;
    await page.goto("/app/produits/nouveau");
    await page.getByLabel("Nom du produit").fill("Lampe test E2E");
    await page.getByLabel("Catégorie").fill("Sport");
    await page.getByRole("button", { name: "Créer la fiche" }).click();
    await page.waitForURL(/\?cree=1/);

    await page.goto("/app/comparer?choisir=1");
    await page.locator("label", { hasText: "Gourde test E2E" }).locator("input").check();
    await page.locator("label", { hasText: "Lampe test E2E" }).locator("input").check();
    await page.getByRole("button", { name: "Comparer", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Conclusion automatique" })).toBeVisible();
    const text = normalize(await page.locator("main").innerText());
    expect(text).not.toMatch(/se vendra(?! )|ventes prévues|chiffre d’affaires prévu/i);
  });

  test("un import CSV rejette les lignes invalides une par une", async () => {
    const page = customer.page;
    await page.goto("/app/sources");
    const form = page.locator("form", { has: page.getByRole("button", { name: "Importer", exact: true }) });
    await form.getByLabel("Contenu du fichier").selectOption("products");
    await form.getByLabel("Fichier", { exact: true }).setInputFiles({
      name: "produits.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("nom;categorie\nTapis test E2E;Maison\n;Sans nom\n", "utf8"),
    });
    await form.getByRole("button", { name: "Importer", exact: true }).click();
    await expect(form.getByText(/1 ligne\(s\) importée\(s\) sur 2, 1 rejetée/)).toBeVisible();
  });

  test("un rachat pendant l’accès ajoute 30 jours à la suite de la période en cours", async () => {
    const before = Date.now();
    const message = await recordPayment(admin.page, { email: customer.email });
    expect(message).toContain("30 jours ajoutés à la suite de la période en cours");
    expect(message).toContain(frenchDate(new Date(before + 60 * DAY)));
  });

  test("à la fin de la période, l’accès s’arrête seul et aucun prélèvement n’a lieu", async () => {
    await travelAccessBack(customer.email, 61);
    const response = await runCron(customer.page, "expire_subscriptions");
    expect(response.status()).toBe(200);

    const page = customer.page;
    await page.goto("/app/abonnement");
    await expect(page.getByText("Expiré").first()).toBeVisible();
    await page.goto(`/app/produits/${productSlug}`);
    await expect(page).toHaveURL(/\/app\/abonnement\?acces=premium/);
    await page.goto("/app/alertes");
    await expect(page.getByText("Accès Premium terminé")).toBeVisible();
    await expect(page.getByText(/Aucun prélèvement n’a eu lieu/)).toBeVisible();

    const { rows } = await db.query("select count(*)::int as n from payments where lower(buyer_email) = lower($1)", [customer.email]);
    expect(rows[0].n).toBe(2);
  });

  test("un rachat volontaire rouvre l’accès et les données du client sont conservées", async () => {
    const message = await recordPayment(admin.page, { email: customer.email, orderId: repurchaseOrder });
    expect(message).toContain("Accès Premium ouvert jusqu’au");
    await customer.page.goto(`/app/produits/${productSlug}`);
    await expect(customer.page.getByRole("heading", { name: "Gourde test E2E" })).toBeVisible();
  });

  test("un remboursement enregistré annule la période liée et prévient le client", async () => {
    const page = admin.page;
    await page.goto(`/admin/paiements?q=${encodeURIComponent(repurchaseOrder)}`);
    const table = page.getByRole("region", { name: "Tous les paiements" });
    const row = table.getByRole("row").filter({ hasText: repurchaseOrder });
    await row.getByText("Traiter").click();
    await row.getByLabel("Remboursement fait dans Beacons").fill("Remboursement test E2E");
    await row.getByRole("button", { name: "Enregistrer le remboursement" }).click();
    await expect(row.getByText("Remboursé")).toBeVisible();
    await expect(row.getByText(/Annulée le/)).toBeVisible();

    await customer.page.goto("/app/abonnement");
    await expect(customer.page.getByText("Actif", { exact: true })).toHaveCount(0);
    await customer.page.goto("/app/alertes");
    await expect(customer.page.getByText("Paiement remboursé")).toBeVisible();
  });

  test("l’historique du client est visible par l’administrateur", async () => {
    const page = admin.page;
    await page.goto(`/admin/utilisateurs?q=${encodeURIComponent(customer.email)}`);
    await page.getByRole("link", { name: "Client Test" }).first().click();
    await page.waitForURL(/\/admin\/utilisateurs\/[^/?]+$/);
    await expect(page.getByRole("heading", { name: "Historique de l’accès" })).toBeVisible();
    const text = normalize(await page.locator("main").innerText());
    for (const label of ["Accès ouvert", "Accès prolongé de 30 jours", "Accès expiré", "Paiement remboursé, accès retiré"]) expect(text).toContain(label);
  });
});
