import { expect, test } from "@playwright/test";
import { E2E } from "./env";
import { db, newAdmin, newCustomer, recordPayment } from "./helpers";

test("un client Premium ne peut ni voir ni exporter la fiche privée d’un autre client", async ({ browser }) => {
  const admin = await newAdmin(browser);
  const owner = await newCustomer(browser, "proprietaire");
  const other = await newCustomer(browser, "curieux");
  expect(await recordPayment(admin.page, { email: owner.email })).toContain("Accès Premium ouvert");
  expect(await recordPayment(admin.page, { email: other.email })).toContain("Accès Premium ouvert");

  await owner.page.goto("/app/produits/nouveau");
  await owner.page.getByLabel("Nom du produit").fill("Fiche privée E2E");
  await owner.page.getByLabel("Catégorie").fill("Maison");
  await owner.page.getByRole("button", { name: "Créer la fiche" }).click();
  await owner.page.waitForURL(/\?cree=1/);
  const slug = new URL(owner.page.url()).pathname.split("/").pop() ?? "";
  const { rows } = await db.query<{ id: string }>("select id from products where slug = $1", [slug]);
  const id = rows[0].id;

  const page = other.page;
  expect((await page.goto(`/app/produits/${slug}`))?.status()).toBe(404);
  expect((await page.goto(`/app/produits/${slug}/modifier`))?.status()).toBe(404);
  for (const format of ["pdf", "csv"]) {
    expect((await page.request.get(`/api/exports/produit/${id}/${format}`)).status()).toBe(404);
  }
  const compare = await page.request.get(`/api/exports/comparaison?ids=${id}`);
  expect(compare.status()).toBeGreaterThanOrEqual(400);
  await page.goto(`/app/comparer?ids=${id}`);
  await expect(page.getByText("Fiche privée E2E")).toHaveCount(0);
  const list = await page.request.get("/api/exports/produits");
  expect(list.status()).toBe(200);
  expect(await list.text()).not.toContain("Fiche privée E2E");

  await admin.context.close();
  await owner.context.close();
  await other.context.close();
});

test("les exports refusent toute demande sans session", async ({ request }) => {
  const unknown = "00000000-0000-4000-8000-000000000000";
  for (const path of ["/api/exports/produits", "/api/exports/suivi", `/api/exports/comparaison?ids=${unknown}`, `/api/exports/produit/${unknown}/pdf`, `/api/exports/produit/${unknown}/csv`]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(401);
    expect(await response.text(), path).not.toContain("Démonstration");
  }
});

test("le cookie de session est HttpOnly, SameSite=Lax et Secure", async ({ browser }) => {
  const customer = await newCustomer(browser, "cookie", { verify: false });
  const session = (await customer.context.cookies()).find((cookie) => cookie.name.endsWith("better-auth.session_token"));
  expect(session, "cookie de session").toBeDefined();
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");
  expect(session?.secure).toBe(true);
  await customer.context.close();
});

test("une modification de compte envoyée depuis un autre site est refusée", async ({ browser }) => {
  const customer = await newCustomer(browser, "csrf", { verify: false });
  const response = await customer.page.request.post("/api/auth/update-user", {
    headers: { origin: "https://site-externe.example" },
    data: { name: "Nom modifié par un autre site" },
  });
  expect(response.status()).toBe(403);
  const { rows } = await db.query<{ name: string }>('select name from "user" where lower(email) = lower($1)', [customer.email]);
  expect(rows[0].name).toBe("Client Test");

  // Control: the same request from the application itself is accepted, so the refusal above comes from the origin check.
  const own = await customer.page.request.post("/api/auth/update-user", { headers: { origin: E2E.baseURL }, data: { name: "Nom modifié par le client" } });
  expect(own.status()).toBe(200);
  const after = await db.query<{ name: string }>('select name from "user" where lower(email) = lower($1)', [customer.email]);
  expect(after.rows[0].name).toBe("Nom modifié par le client");
  await customer.context.close();
});
