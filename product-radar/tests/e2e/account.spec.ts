import { expect, test } from "@playwright/test";
import { db, newAdmin, newCustomer, PASSWORD } from "./helpers";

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

    // The journal keeps the entries of the deleted account, without a link to a page that no longer exists.
    const { rows } = await db.query<{ target_id: string }>("select target_id from audit_logs where action = 'auth.account_deleted' order by created_at desc limit 1");
    const deletedId = rows[0].target_id;
    const admin = await newAdmin(browser);
    await admin.page.goto("/admin/journal?action=auth.account_deleted");
    const row = admin.page.getByRole("row").filter({ hasText: deletedId }).first();
    await expect(row.getByText("Compte supprimé")).toBeVisible();
    await expect(admin.page.locator(`a[href="/admin/utilisateurs/${deletedId}"]`)).toHaveCount(0);
    await admin.context.close();
  });
});
