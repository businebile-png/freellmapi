import { expect, test } from "@playwright/test";
import { E2E } from "./env";
import { db, newAdmin, newCustomer, normalize, recordPayment, signUp, uniqueEmail, uniqueId, verifyEmail } from "./helpers";

test.describe("paiements : cas limites", () => {
  test("un montant ou une devise différents de l’offre n’ouvrent aucun accès", async ({ browser }) => {
    const admin = await newAdmin(browser);
    const customer = await newCustomer(browser, "montant");
    const wrongAmount = await recordPayment(admin.page, { email: customer.email, amount: "9,99" });
    expect(wrongAmount).toContain("À vérifier : Montant différent du prix de l’offre");
    const wrongCurrency = await recordPayment(admin.page, { email: customer.email, currency: "USD" });
    expect(wrongCurrency).toContain("À vérifier : Devise différente de celle de l’offre");
    await customer.page.goto("/app/abonnement");
    await expect(customer.page.getByText("Paiement en cours de vérification")).toBeVisible();
    await customer.page.goto("/app/produits/nouveau");
    await expect(customer.page).toHaveURL(/\/app\/abonnement\?acces=premium/);
    await admin.context.close();
    await customer.context.close();
  });

  test("une même commande ne peut ouvrir l’accès qu’une seule fois", async ({ browser }) => {
    const admin = await newAdmin(browser);
    const customer = await newCustomer(browser, "doublon-commande");
    const orderId = uniqueId("unique");
    expect(await recordPayment(admin.page, { email: customer.email, orderId })).toContain("Accès Premium ouvert");
    expect(await recordPayment(admin.page, { email: customer.email, orderId })).toContain("déjà enregistrée");
    const { rows } = await db.query("select count(*)::int as n from access_grants g join payments p on p.id = g.payment_id where p.provider_order_id = $1", [orderId]);
    expect(rows[0].n).toBe(1);
    await admin.context.close();
    await customer.context.close();
  });

  test("achat avant la création du compte : l’accès s’ouvre à la confirmation de l’adresse", async ({ browser }) => {
    const admin = await newAdmin(browser);
    const email = uniqueEmail("achat-avant");
    expect(await recordPayment(admin.page, { email })).toContain("Aucun compte avec cette adresse");

    const context = await browser.newContext();
    const page = await context.newPage();
    await signUp(page, email);
    await page.goto("/app/abonnement");
    await expect(page.getByText("Actif", { exact: true })).toHaveCount(0);
    await verifyEmail(page, email);
    await page.goto("/app/abonnement");
    await expect(page.getByText("Actif").first()).toBeVisible();
    await admin.context.close();
    await context.close();
  });

  test("adresse non confirmée : l’administrateur peut confirmer l’identité avec une note tracée", async ({ browser }) => {
    const admin = await newAdmin(browser);
    const customer = await newCustomer(browser, "non-confirme", { verify: false });
    const orderId = uniqueId("identite");
    expect(await recordPayment(admin.page, { email: customer.email, orderId })).toContain("Adresse e-mail du compte non confirmée");

    await admin.page.goto(`/admin/paiements?q=${encodeURIComponent(orderId)}`);
    const row = admin.page.getByRole("region", { name: "Tous les paiements" }).getByRole("row").filter({ hasText: orderId });
    await row.getByText("Traiter").click();
    await row.getByLabel("Vérification d’identité").fill("Commande et compte vérifiés par échange avec l’acheteur depuis l’adresse de la commande.");
    await row.getByRole("button", { name: "Vérifier et ouvrir l’accès" }).click();
    await expect(row.getByText("Accès ouvert").first()).toBeVisible();

    await customer.page.goto("/app/abonnement");
    await expect(customer.page.getByText("Actif").first()).toBeVisible();
    const { rows } = await db.query("select count(*)::int as n from audit_logs where action = 'billing.access_granted' and metadata->>'identityConfirmed' = 'true'");
    expect(rows[0].n).toBeGreaterThan(0);
    await admin.context.close();
    await customer.context.close();
  });

  test("l’API d’import des commandes exige son jeton et ignore les doublons", async ({ request }) => {
    const email = uniqueEmail("api-import");
    const orderId = uniqueId("api");
    const payload = { orders: [{ orderId, buyerEmail: email, amountCents: 1999, currency: "EUR", status: "paid", purchasedAt: new Date().toISOString() }] };
    const url = "/api/admin/beacons/orders/import";
    expect((await request.post(url, { data: payload })).status()).toBe(401);
    expect((await request.post(url, { data: payload, headers: { authorization: "Bearer mauvais-jeton" } })).status()).toBe(401);
    const first = await request.post(url, { data: payload, headers: { authorization: `Bearer ${E2E.importToken}` } });
    expect(first.status()).toBe(200);
    expect((await first.json()).results[0]).toMatchObject({ orderId, duplicate: false, activation: "awaiting_account" });
    const second = await request.post(url, { data: payload, headers: { authorization: `Bearer ${E2E.importToken}` } });
    expect((await second.json()).results[0]).toMatchObject({ orderId, duplicate: true });
    const invalid = await request.post(url, { data: { orders: [{ orderId: "x" }] }, headers: { authorization: `Bearer ${E2E.importToken}` } });
    expect(invalid.status()).toBe(400);
  });

  test("les automatisations planifiées exigent leur secret", async ({ request }) => {
    expect((await request.get("/api/cron/expire_subscriptions")).status()).toBe(401);
    expect((await request.get("/api/cron/expire_subscriptions", { headers: { authorization: "Bearer faux" } })).status()).toBe(401);
    expect((await request.get("/api/cron/inconnue", { headers: { authorization: `Bearer ${E2E.cronSecret}` } })).status()).toBe(404);
    const ok = await request.get("/api/cron/purge", { headers: { authorization: `Bearer ${E2E.cronSecret}` } });
    expect(ok.status()).toBe(200);
  });

  test("le support consulte les paiements sans pouvoir agir", async ({ browser }) => {
    const admin = await newAdmin(browser);
    const support = await newCustomer(browser, "support");
    await admin.page.goto(`/admin/utilisateurs?q=${encodeURIComponent(support.email)}`);
    await admin.page.getByRole("link", { name: "Client Test" }).first().click();
    await admin.page.getByLabel("Nouveau rôle").selectOption("support");
    await admin.page.getByRole("button", { name: "Changer le rôle" }).click();
    await expect(admin.page.getByText("Rôle mis à jour.")).toBeVisible();

    await support.page.goto("/admin/paiements");
    await expect(support.page.getByText("Lecture seule").first()).toBeVisible();
    await expect(support.page.getByRole("button", { name: "Enregistrer la commande" })).toHaveCount(0);
    await support.page.goto("/admin/messages");
    await expect(support.page.getByRole("heading", { name: "Messages" })).toBeVisible();
    const text = normalize(await support.page.locator("body").innerText());
    expect(text).toContain("Support (lecture et messages)");
    await admin.context.close();
    await support.context.close();
  });
});
