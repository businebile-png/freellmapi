import { mkdir } from "node:fs/promises";
import { devices, test, type Browser, type Page } from "@playwright/test";
import { db, newAdmin, recordPayment, signUp, verifyEmail } from "../e2e/helpers";

/**
 * Real screenshots of the application for the sales page and documentation.
 * Only demonstration data appears (labelled as such in the interface); the
 * sample accounts are named "Démo" so no screenshot suggests a real customer.
 * Output: documentation/beacons/captures/*.png (device scale factor 2), in the
 * dark theme; with CAPTURE_THEME=light, the light theme in captures/theme-clair/.
 */

const THEME = process.env.CAPTURE_THEME === "light" ? "light" : "dark";
const OUT = THEME === "light" ? "documentation/beacons/captures/theme-clair" : "documentation/beacons/captures";

async function account(browser: Browser, email: string, options: { premium: boolean; adminPage?: Page; mobile?: boolean }) {
  const context = await browser.newContext(
    options.mobile ? { ...devices["iPhone 13"], colorScheme: THEME, locale: "fr-FR", timezoneId: "Europe/Paris" } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: THEME, locale: "fr-FR", timezoneId: "Europe/Paris" },
  );
  const page = await context.newPage();
  await signUp(page, email, "Démo");
  await verifyEmail(page, email);
  if (options.premium && options.adminPage) await recordPayment(options.adminPage, { email });
  return { context, page };
}

async function shot(page: Page, path: string, file: string, fullPage = false) {
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/${file}`, fullPage });
}

test("captures d’écran de l’application (données de démonstration)", async ({ browser }) => {
  await mkdir(OUT, { recursive: true });
  const admin = await newAdmin(browser);
  const { rows } = await db.query<{ id: string; slug: string }>(
    "select p.id, p.slug from products p join lateral (select total from score_snapshots s where s.product_id = p.id order by computed_at desc limit 1) s on true where p.is_demo order by s.total desc limit 3",
  );
  const top = rows[0].slug;

  const visitor = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: THEME, locale: "fr-FR" });
  await shot(await visitor.newPage(), "/", "01-accueil.png");
  await visitor.close();

  const free = await account(browser, "demo.gratuit@product-radar.test", { premium: false });
  await shot(free.page, "/app", "02-tableau-de-bord-demonstration.png");
  await free.context.close();

  const premium = await account(browser, "demo.premium@product-radar.test", { premium: true, adminPage: admin.page });
  await shot(premium.page, "/app/produits?donnees=demo", "03-decouverte-produits.png");
  await shot(premium.page, `/app/produits/${top}`, "04-fiche-produit.png");
  await shot(premium.page, `/app/produits/${top}`, "04b-fiche-produit-complete.png", true);
  await shot(premium.page, "/app/tendances?donnees=demo", "05-radar-tendances.png");
  await shot(premium.page, `/app/comparer?ids=${rows.map((r) => r.id).join(",")}`, "06-comparateur.png");
  await premium.page.goto(`/app/analyste?produit=${top}`);
  await premium.page.getByRole("button", { name: "Lancer l’analyse" }).click();
  await premium.page.getByRole("heading", { name: "Recommandations" }).first().waitFor();
  await shot(premium.page, `/app/analyste?produit=${top}`, "07-analyste.png");
  await shot(premium.page, `/app/analyste?produit=${top}`, "07b-analyste-complet.png", true);
  await shot(premium.page, "/app/abonnement", "08-abonnement-actif.png");
  await premium.context.close();

  const mobile = await account(browser, "demo.mobile@product-radar.test", { premium: true, adminPage: admin.page, mobile: true });
  await shot(mobile.page, `/app/produits/${top}`, "09-mobile-fiche-produit.png");
  await mobile.context.close();
  await admin.context.close();
});
