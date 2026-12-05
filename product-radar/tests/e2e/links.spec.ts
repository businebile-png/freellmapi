import { expect, test, type Page } from "@playwright/test";
import { newAdmin, newCustomer, recordPayment } from "./helpers";

/**
 * Follows every internal link reachable from a starting page and checks that
 * each one answers without error. Links that only differ by parameter values
 * (filters, pages) are visited once per set of parameter names, so the crawl
 * stays bounded. Downloads (/api/...) are fetched instead of opened. A link
 * pointing nowhere ("#", "javascript:") counts as a fake button.
 */
async function crawl(page: Page, start: string, keep: (path: string) => boolean, limit = 250) {
  const seen = new Set<string>();
  const queue = [start];
  const visited: string[] = [];
  const failures: string[] = [];
  const fake: string[] = [];
  const shape = (url: URL) => `${url.pathname}?${[...url.searchParams.keys()].sort().join("&")}`;
  seen.add(shape(new URL(start, "http://x")));
  while (queue.length > 0 && visited.length < limit) {
    const path = queue.shift()!;
    visited.push(path);
    if (path.startsWith("/api/")) {
      const response = await page.request.get(path);
      if (response.status() >= 400) failures.push(`${path} → ${response.status()}`);
      continue;
    }
    const response = await page.goto(path);
    const status = response?.status() ?? 0;
    if (status >= 400) {
      failures.push(`${path} → ${status}`);
      continue;
    }
    const hrefs = await page.locator("a[href]").evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
    for (const href of hrefs) {
      if (href === "#" || href.startsWith("javascript:")) fake.push(`${path} : ${href}`);
      if (!href.startsWith("/") || href.startsWith("//")) continue;
      const url = new URL(href, "http://x");
      const target = `${url.pathname}${url.search}`;
      const key = shape(url);
      if (seen.has(key) || !keep(url.pathname)) continue;
      seen.add(key);
      queue.push(target);
    }
  }
  console.log(`[liens] ${start} : ${visited.length} adresses visitées, ${failures.length} en erreur, ${fake.length} liens factices`);
  return { visited, failures, fake };
}

test.describe("liens internes", () => {
  test("site public : aucun lien mort ni factice", async ({ page }) => {
    const result = await crawl(page, "/", (path) => !path.startsWith("/app") && !path.startsWith("/admin"));
    expect(result.visited.length).toBeGreaterThan(10);
    expect(result.failures).toEqual([]);
    expect(result.fake).toEqual([]);
  });

  test("application Premium : aucun lien mort ni factice, et la session reste ouverte", async ({ browser }) => {
    test.setTimeout(180_000);
    const admin = await newAdmin(browser);
    const customer = await newCustomer(browser, "liens");
    expect(await recordPayment(admin.page, { email: customer.email })).toContain("Accès Premium ouvert");
    await admin.context.close();
    const result = await crawl(customer.page, "/app", (path) => path.startsWith("/app") || path.startsWith("/api/exports"));
    expect(result.visited.length).toBeGreaterThan(30);
    expect(result.failures).toEqual([]);
    expect(result.fake).toEqual([]);
    // No GET link may change the session (a sign-out or any action must be a form).
    await customer.page.goto("/app/compte");
    await expect(customer.page).toHaveURL(/\/app\/compte/);
    await customer.context.close();
  });

  test("administration : aucun lien mort ni factice", async ({ browser }) => {
    test.setTimeout(180_000);
    const admin = await newAdmin(browser);
    const result = await crawl(admin.page, "/admin", (path) => path.startsWith("/admin"), 120);
    expect(result.visited.length).toBeGreaterThan(7);
    expect(result.failures).toEqual([]);
    expect(result.fake).toEqual([]);
    await admin.page.goto("/admin");
    await expect(admin.page).toHaveURL(/\/admin$/);
    await admin.context.close();
  });
});
