import { devices, expect, test, type Page } from "@playwright/test";
import { db, newAdmin, newCustomer, recordPayment, signUp, uniqueEmail } from "./helpers";

/** Two phone widths, 390 px (iPhone 13) and 320 px (iPhone SE), and a 768 px tablet (iPad Mini), all on Chromium. */
const PHONES = [
  { name: "iPhone 13", options: devices["iPhone 13"] },
  { name: "iPhone SE", options: devices["iPhone SE"] },
  // Tablet: the width where the public header switches layouts (found by Hallmark's checker).
  { name: "iPad Mini", options: devices["iPad Mini"] },
];

const PUBLIC_PATHS = ["/", "/tarifs", "/fonctionnalites", "/faq", "/contact", "/connexion", "/inscription", "/mot-de-passe-oublie", "/conditions", "/remboursement", "/confidentialite", "/mentions-legales"];
const ADMIN_PATHS = ["/admin", "/admin/utilisateurs", "/admin/paiements", "/admin/sources", "/admin/automatisations", "/admin/journal", "/admin/messages"];

/**
 * Widest part of the page past the right edge of the screen. Measuring the
 * elements (not only the document scroll width) also catches content that is
 * cut off without any scrollbar. Content inside a horizontal scroll area is
 * ignored: wide tables scroll on purpose inside their frame.
 */
async function overflowOf(page: Page): Promise<{ px: number; element: string }> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    let px = document.documentElement.scrollWidth - width;
    let element = px > 1 ? "document" : "";
    for (const el of document.querySelectorAll("body *")) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0 || box.right - width <= px) continue;
      let insideScrollArea = false;
      for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const overflowX = getComputedStyle(parent).overflowX;
        if (overflowX === "auto" || overflowX === "scroll") {
          insideScrollArea = true;
          break;
        }
      }
      if (insideScrollArea) continue;
      px = box.right - width;
      element = `${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").slice(0, 80)}`;
    }
    return { px: Math.round(px), element };
  });
}

async function expectFitsOnScreen(page: Page, device: string, path: string) {
  const response = await page.goto(path);
  expect(response?.status(), path).toBeLessThan(400);
  const { px, element } = await overflowOf(page);
  expect(px, `${device}, ${path} : ${px} px hors écran (${element})`).toBeLessThanOrEqual(1);
}

test.describe("affichage mobile", () => {
  test("pages publiques : aucun contenu hors écran", async ({ browser }) => {
    for (const phone of PHONES) {
      const context = await browser.newContext(phone.options);
      const page = await context.newPage();
      for (const path of PUBLIC_PATHS) await expectFitsOnScreen(page, phone.name, path);
      await context.close();
    }
  });

  test("application Premium et administration : aucun contenu hors écran", async ({ browser }) => {
    const admin = await newAdmin(browser);
    const customer = await newCustomer(browser, "mobile");
    expect(await recordPayment(admin.page, { email: customer.email })).toContain("Accès Premium ouvert");
    const { rows } = await db.query<{ id: string; slug: string }>("select id, slug from products where is_demo = true order by slug limit 3");
    const slug = rows[0].slug;
    // An analysis is stored first, so the analyst page shows a full result.
    await customer.page.goto(`/app/analyste?produit=${slug}`);
    await customer.page.getByRole("button", { name: "Lancer l’analyse" }).click();
    await customer.page.getByRole("heading", { name: "Recommandations" }).first().waitFor();

    const appPaths = [
      "/app",
      "/app/produits",
      "/app/produits?donnees=demo",
      `/app/produits/${slug}`,
      "/app/produits/nouveau",
      "/app/tendances?donnees=demo",
      "/app/concurrence?donnees=demo",
      `/app/comparer?ids=${rows.map((r) => r.id).join(",")}`,
      `/app/analyste?produit=${slug}`,
      "/app/favoris",
      "/app/suivi",
      "/app/alertes",
      "/app/exports",
      "/app/sources",
      "/app/historique",
      "/app/abonnement",
      "/app/compte",
    ];
    const sessions = [
      { state: await customer.context.storageState(), paths: appPaths },
      { state: await admin.context.storageState(), paths: ADMIN_PATHS },
    ];
    for (const phone of PHONES) {
      for (const session of sessions) {
        const context = await browser.newContext({ ...phone.options, storageState: session.state });
        const page = await context.newPage();
        for (const path of session.paths) await expectFitsOnScreen(page, phone.name, path);
        await context.close();
      }
    }
    await customer.context.close();
    await admin.context.close();
  });

  test("menu mobile fonctionnel", async ({ browser }) => {
    const context = await browser.newContext(devices["iPhone 13"]);
    const page = await context.newPage();
    await signUp(page, uniqueEmail("menu"));
    await page.goto("/app");
    await page.getByText("Menu", { exact: true }).click();
    await page.getByRole("link", { name: "Tendances" }).click();
    await expect(page).toHaveURL(/\/app\/tendances/);
    await expect(page.getByRole("link", { name: "Comparateur" })).toBeHidden();
    await context.close();
  });
});
