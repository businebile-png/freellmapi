import { expect, test } from "@playwright/test";
import { newAdmin, normalize } from "./helpers";

test.describe("site public", () => {
  test("le prix unique, la durée et l’absence de renouvellement sont affichés partout, sans faux prix barré", async ({ page }) => {
    for (const path of ["/", "/tarifs"]) {
      await page.goto(path);
      const text = normalize(await page.locator("body").innerText());
      expect(text).toContain("19,99 €");
      expect(text).toContain("30 jours");
      expect(text).toContain("Paiement unique — aucun renouvellement automatique");
      const amounts = text.match(/\d+,\d{2} ?€/g) ?? [];
      expect(amounts.length).toBeGreaterThan(0);
      for (const amount of amounts) expect(amount).toBe("19,99 €");
      expect(await page.locator("s, del, strike, .line-through").count()).toBe(0);
    }
    for (const path of ["/faq"]) {
      await page.goto(path);
      // FAQ answers sit in collapsed <details>: read the text content.
      expect(normalize((await page.locator("main").textContent()) ?? "")).toContain("19,99 €");
    }
  });

  test("tant que le lien Beacons n’est pas configuré, aucun bouton d’achat n’est proposé", async ({ page }) => {
    await page.goto("/tarifs");
    await expect(page.getByText("Vente pas encore ouverte")).toBeVisible();
    expect(await page.locator('a[href*="beacons"]').count()).toBe(0);
  });

  test("les pages légales s’affichent comme brouillons avec les valeurs à compléter", async ({ page }) => {
    for (const path of ["/mentions-legales", "/confidentialite", "/conditions", "/remboursement"]) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator("h1")).toBeVisible();
      await expect(page.getByText(/doit être relu par un professionnel du droit|relu par un professionnel/).first()).toBeVisible();
    }
    await page.goto("/mentions-legales");
    await expect(page.getByText(/À compléter/).first()).toBeVisible();
    await page.goto("/remboursement");
    const text = normalize(await page.locator("body").innerText());
    expect(text).toContain("14 jours");
    expect(text).toContain("0,67 €");
  });

  test("robots.txt et sitemap.xml excluent l’espace privé", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    for (const path of ["/app", "/admin", "/api"]) expect(robots).toContain(`Disallow: ${path}`);
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/tarifs");
    expect(sitemap).not.toContain("/app");
  });

  test("les en-têtes de sécurité sont présents", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();
    expect(headers["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["strict-transport-security"]).toContain("max-age=");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("le formulaire de contact exige le consentement, enregistre le message et l’équipe le voit", async ({ page, browser }) => {
    const subject = `Question sur l’offre ${Date.now()}`;
    await page.goto("/contact");
    await page.getByLabel("Nom").fill("Visiteur Test");
    await page.getByLabel("Adresse e-mail").fill("visiteur@product-radar.test");
    await page.getByLabel("Sujet").fill(subject);
    await page.getByLabel("Message", { exact: true }).fill("Bonjour, l’accès démarre-t-il au paiement ou à l’activation ?");
    const consent = page.getByRole("checkbox", { name: /J’accepte/ });
    await expect(consent).toHaveAttribute("required", "");
    await consent.check();
    await page.getByRole("button", { name: /Envoyer/ }).click();
    await expect(page.getByText("Message envoyé. Nous vous répondrons par e-mail.")).toBeVisible();

    const admin = await newAdmin(browser);
    await admin.page.goto("/admin/messages");
    await expect(admin.page.getByText(subject)).toBeVisible();
    await admin.context.close();
  });

  test("une page inconnue renvoie une page 404 en français", async ({ page }) => {
    const response = await page.goto("/page-qui-n-existe-pas");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  });
});
