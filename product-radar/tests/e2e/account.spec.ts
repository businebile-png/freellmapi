import { expect, test } from "@playwright/test";
import { newCustomer, PASSWORD } from "./helpers";

test.describe("compte et données personnelles", () => {
  test("export des données personnelles en JSON", async ({ browser }) => {
    const customer = await newCustomer(browser, "export-rgpd");
    const response = await customer.page.request.get("/api/compte/donnees");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-disposition"]).toContain("attachment");
    const data = await response.json();
    expect(JSON.stringify(data)).toContain(customer.email);
    await customer.context.close();
  });

  test("suppression du compte : confirmation exigée, puis connexion impossible", async ({ browser }) => {
    const customer = await newCustomer(browser, "suppression");
    const page = customer.page;
    await page.goto("/app/compte");
    await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
    await page.getByLabel("Saisissez SUPPRIMER").fill("SUPPRIMER");
    await page.getByRole("button", { name: "Supprimer définitivement" }).click();
    await page.waitForURL(/\/\?compte-supprime=1/);
    await expect(page.getByText("Votre compte a été supprimé.")).toBeVisible();

    await page.goto("/connexion");
    await page.getByLabel("Adresse e-mail").fill(customer.email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByText(/incorrect/i)).toBeVisible();
    await customer.context.close();
  });
});
