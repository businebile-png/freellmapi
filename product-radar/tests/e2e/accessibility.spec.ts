import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { E2E } from "./env";
import { db, newAdmin, newCustomer, recordPayment } from "./helpers";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

type Finding = { page: string; id: string; impact: string; help: string; nodes: number; targets: string[] };

async function audit(page: Page, path: string, findings: Finding[], expectedStatus?: number) {
  const response = await page.goto(path);
  if (expectedStatus) expect(response?.status(), path).toBe(expectedStatus);
  else expect(response?.status(), path).toBeLessThan(400);
  const result = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  for (const v of result.violations) {
    findings.push({ page: path, id: v.id, impact: v.impact ?? "unknown", help: v.help, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) });
  }
}

/** Renders every page of the context in the given theme (the choice the theme button stores). */
async function useTheme(context: BrowserContext, theme: "dark" | "light") {
  await context.addCookies([{ name: "theme", value: theme, url: E2E.baseURL }]);
}

function report(findings: Finding[]) {
  for (const f of findings) console.log(`[axe] ${f.impact} ${f.id} on ${f.page} (${f.nodes}): ${f.help} :: ${f.targets.join(" | ")}`);
  return findings.filter((f) => f.impact === "serious" || f.impact === "critical");
}

for (const theme of ["dark", "light"] as const) {
  test.describe(`accessibilité (axe-core, WCAG 2.2 A et AA), thème ${theme === "dark" ? "sombre" : "clair"}`, () => {
    test("pages publiques", async ({ page }) => {
      await useTheme(page.context(), theme);
      const findings: Finding[] = [];
      for (const path of ["/", "/fonctionnalites", "/tarifs", "/faq", "/contact", "/inscription", "/connexion", "/mot-de-passe-oublie", "/conditions", "/remboursement", "/confidentialite", "/mentions-legales"]) {
        await audit(page, path, findings);
      }
      await audit(page, "/page-inexistante-a11y", findings, 404);
      expect(report(findings)).toEqual([]);
    });

    test("application Premium", async ({ browser }) => {
      const admin = await newAdmin(browser);
      const customer = await newCustomer(browser, `a11y-${theme}`);
      await useTheme(customer.context, theme);
      expect(await recordPayment(admin.page, { email: customer.email })).toContain("Accès Premium ouvert");
      const { rows } = await db.query<{ id: string; slug: string }>("select id, slug from products where is_demo = true order by slug limit 2");
      const findings: Finding[] = [];
      const paths = [
        "/app",
        "/app/produits",
        `/app/produits/${rows[0].slug}`,
        "/app/produits/nouveau",
        "/app/tendances",
        "/app/concurrence",
        `/app/comparer?ids=${rows.map((r) => r.id).join(",")}`,
        "/app/analyste",
        "/app/favoris",
        "/app/suivi",
        "/app/alertes",
        "/app/exports",
        "/app/sources",
        "/app/historique",
        "/app/abonnement",
        "/app/compte",
      ];
      for (const path of paths) await audit(customer.page, path, findings);
      await customer.context.close();
      await admin.context.close();
      expect(report(findings)).toEqual([]);
    });

    test("administration", async ({ browser }) => {
      const admin = await newAdmin(browser);
      await useTheme(admin.context, theme);
      const findings: Finding[] = [];
      for (const path of ["/admin", "/admin/utilisateurs", "/admin/paiements", "/admin/sources", "/admin/automatisations", "/admin/journal", "/admin/messages"]) {
        await audit(admin.page, path, findings);
      }
      await admin.context.close();
      expect(report(findings)).toEqual([]);
    });
  });
}
