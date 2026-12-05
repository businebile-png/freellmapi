import { expect, test } from "@playwright/test";
import { E2E } from "./env";
import { linkIn, PASSWORD, signIn, signUp, uniqueEmail, verifyEmail, waitForMail } from "./helpers";

test.describe("authentification et accès", () => {
  test("l’espace privé redirige vers la connexion sans session", async ({ page }) => {
    await page.goto("/app/produits");
    await expect(page).toHaveURL(/\/connexion\?next=%2Fapp%2Fproduits/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/connexion\?next=%2Fadmin/);
  });

  test("inscription, confirmation de l’adresse, déconnexion et reconnexion", async ({ page }) => {
    const email = uniqueEmail("inscription");
    await signUp(page, email, "Camille Test");
    await expect(page.getByText("Compte créé")).toBeVisible();
    await expect(page.getByText("Adresse e-mail à confirmer")).toBeVisible();
    await verifyEmail(page, email);
    await expect(page.getByText("Adresse e-mail à confirmer")).toHaveCount(0);

    await page.getByRole("button", { name: "Se déconnecter" }).first().click();
    await expect(page).toHaveURL(/\/connexion\?deconnecte=1/);

    await page.getByLabel("Adresse e-mail").fill(email);
    await page.getByLabel("Mot de passe", { exact: true }).fill("mauvais-mot-de-passe");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByText(/incorrect/i)).toBeVisible();

    await signIn(page, email);
    await expect(page.getByRole("heading", { name: "Bonjour Camille" })).toBeVisible();
  });

  test("une inscription avec une adresse déjà utilisée ne révèle pas l’existence du compte de façon technique", async ({ page }) => {
    const email = uniqueEmail("doublon");
    await signUp(page, email);
    await page.context().clearCookies();
    await page.goto("/inscription");
    await page.getByLabel("Nom", { exact: true }).fill("Autre Personne");
    await page.getByLabel("Adresse e-mail").fill(email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
    await page.getByLabel("Confirmation du mot de passe").fill(PASSWORD);
    await page.locator('input[name="terms"]').check();
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByText(/Impossible de créer un compte avec cette adresse/)).toBeVisible();
  });

  test("réinitialisation du mot de passe par lien e-mail", async ({ page }) => {
    const email = uniqueEmail("reinit");
    await signUp(page, email);
    await page.context().clearCookies();
    const before = Date.now();
    await page.goto("/mot-de-passe-oublie");
    await page.getByLabel("Adresse e-mail du compte").fill(email);
    await page.getByRole("button", { name: "Recevoir un lien" }).click();
    await expect(page.getByText(/Si un compte correspond à cette adresse/)).toBeVisible();
    const mail = await waitForMail(email, "réinitialisation", before);
    await page.goto(linkIn(mail.text));
    await expect(page).toHaveURL(/\/reinitialiser\?token=/);
    const fresh = "nouveau-mot-de-passe-456";
    await page.getByLabel("Nouveau mot de passe").fill(fresh);
    await page.getByLabel("Confirmation").fill(fresh);
    await page.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
    await expect(page).toHaveURL(/\/connexion\?reinitialise=1/);
    await signIn(page, email, fresh);
    await expect(page).toHaveURL(/\/app/);
  });

  test("une demande de réinitialisation pour une adresse inconnue reçoit la même réponse neutre", async ({ page }) => {
    await page.goto("/mot-de-passe-oublie");
    await page.getByLabel("Adresse e-mail du compte").fill(uniqueEmail("inconnu"));
    await page.getByRole("button", { name: "Recevoir un lien" }).click();
    await expect(page.getByText(/Si un compte correspond à cette adresse/)).toBeVisible();
  });

  test("le paramètre next ne permet pas de rediriger vers un autre site", async ({ page }) => {
    const email = uniqueEmail("redirect");
    await signUp(page, email);
    await page.context().clearCookies();
    await signIn(page, email, PASSWORD, "//evil.example/piege");
    expect(new URL(page.url()).host).toBe(new URL(E2E.baseURL).host);
  });

  test("un client ne peut pas ouvrir l’administration", async ({ page }) => {
    await signUp(page, uniqueEmail("pasadmin"));
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/app\?acces=refuse/);
    await expect(page.getByText("Accès refusé")).toBeVisible();
    await page.goto("/admin/paiements");
    await expect(page).toHaveURL(/\/app\?acces=refuse/);
  });

  test("sans accès Premium : démonstration en lecture seule et fonctions Premium verrouillées", async ({ page }) => {
    await signUp(page, uniqueEmail("gratuit"));
    await page.goto("/app/produits");
    await expect(page.getByText(/Données de démonstration/).first()).toBeVisible();
    await page.goto("/app/produits?donnees=reelles");
    await expect(page.getByText(/Données de démonstration/).first()).toBeVisible();
    await page.goto("/app/analyste");
    await expect(page.getByText(/fait partie de l’accès Premium/).first()).toBeVisible();
    await page.goto("/app/produits/nouveau");
    await expect(page).toHaveURL(/\/app\/abonnement\?acces=premium/);
    const exportResponse = await page.request.get("/api/exports/produits");
    expect(exportResponse.status()).toBe(403);
  });
});
