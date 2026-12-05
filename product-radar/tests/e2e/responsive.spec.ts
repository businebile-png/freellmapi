import { devices, expect, test } from "@playwright/test";
import { signUp, uniqueEmail } from "./helpers";

test.use({ ...devices["iPhone 13"], defaultBrowserType: "chromium" });

async function expectNoHorizontalScroll(page: import("@playwright/test").Page, path: string) {
  await page.goto(path);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `défilement horizontal sur ${path}`).toBeLessThanOrEqual(1);
}

test.describe("affichage mobile", () => {
  test("pages publiques sans défilement horizontal", async ({ page }) => {
    for (const path of ["/", "/tarifs", "/fonctionnalites", "/faq", "/contact", "/connexion", "/inscription", "/conditions"]) {
      await expectNoHorizontalScroll(page, path);
    }
  });

  test("application sans défilement horizontal et menu mobile fonctionnel", async ({ page }) => {
    await signUp(page, uniqueEmail("mobile"));
    for (const path of ["/app", "/app/produits", "/app/tendances", "/app/comparer", "/app/alertes", "/app/abonnement", "/app/compte"]) {
      await expectNoHorizontalScroll(page, path);
    }
    await page.goto("/app");
    await page.getByText("Menu", { exact: true }).click();
    await page.getByRole("link", { name: "Tendances" }).click();
    await expect(page).toHaveURL(/\/app\/tendances/);
    await expect(page.getByRole("link", { name: "Comparateur" })).toBeHidden();
  });
});
