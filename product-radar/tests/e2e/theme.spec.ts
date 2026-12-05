import { expect, test, type Page } from "@playwright/test";
import { newCustomer } from "./helpers";

const DARK_PAGE = "rgb(10, 15, 28)";
const LIGHT_PAGE = "rgb(248, 249, 252)";

const pageColour = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const themeCookie = async (page: Page) => (await page.context().cookies()).find((c) => c.name === "theme")?.value;

test.describe("choix du thème", () => {
  test("sans choix enregistré, le site suit la préférence du système", async ({ browser }) => {
    for (const [colorScheme, colour] of [["dark", DARK_PAGE], ["light", LIGHT_PAGE]] as const) {
      const context = await browser.newContext({ colorScheme });
      const page = await context.newPage();
      await page.goto("/");
      await expect(page.locator("html")).not.toHaveAttribute("data-theme");
      expect(await pageColour(page)).toBe(colour);
      await context.close();
    }
  });

  test("le bouton du site public change le thème et le choix est gardé par le serveur", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "dark" });
    const page = await context.newPage();
    await page.goto("/");
    await page.getByRole("button", { name: "Passer au thème clair" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await pageColour(page)).toBe(LIGHT_PAGE);
    expect(await themeCookie(page)).toBe("light");

    // The next page is rendered by the server in the chosen theme: no flash of the other one.
    const response = await page.goto("/tarifs");
    expect(await response?.text()).toContain('data-theme="light"');
    expect(await pageColour(page)).toBe(LIGHT_PAGE);

    await page.getByRole("button", { name: "Passer au thème sombre" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await pageColour(page)).toBe(DARK_PAGE);
    expect(await themeCookie(page)).toBe("dark");
    await context.close();
  });

  test("le bouton est aussi dans l’application, et sur téléphone dans le menu", async ({ browser }) => {
    const customer = await newCustomer(browser, "theme");
    await customer.page.goto("/app");
    await customer.page.getByRole("button", { name: /Passer au thème (clair|sombre)/ }).first().click();
    const chosen = await customer.page.locator("html").getAttribute("data-theme");
    expect(["dark", "light"]).toContain(chosen);
    await customer.page.reload();
    await expect(customer.page.locator("html")).toHaveAttribute("data-theme", chosen!);

    await customer.page.setViewportSize({ width: 390, height: 844 });
    await customer.page.getByText("Menu", { exact: true }).click();
    const other = chosen === "dark" ? "light" : "dark";
    await customer.page.getByRole("button", { name: other === "light" ? "Passer au thème clair" : "Passer au thème sombre" }).click();
    await expect(customer.page.locator("html")).toHaveAttribute("data-theme", other);
    await customer.context.close();
  });
});
