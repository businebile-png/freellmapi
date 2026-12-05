import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import pg from "pg";
import { E2E } from "./env";

export const PASSWORD = "mot-de-passe-e2e-123";

/** Direct access to the disposable e2e database (time travel, checks). */
export const db = new pg.Pool({ connectionString: E2E.databaseUrl, max: 2 });

let counter = 0;
export function uniqueEmail(label: string): string {
  counter += 1;
  return `${label}.${Date.now().toString(36)}${counter}@product-radar.test`;
}

export function uniqueId(label: string): string {
  counter += 1;
  return `${label}-${Date.now().toString(36)}-${counter}`;
}

/** Collapses every kind of space (including no-break spaces) to a plain one. */
export const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

/** Same output as lib/format.ts formatDate, for expected values. */
export function frenchDate(date: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }).format(date);
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function signUp(page: Page, email: string, name = "Client Test"): Promise<void> {
  await page.goto("/inscription");
  await page.getByLabel("Nom", { exact: true }).fill(name);
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirmation du mot de passe").fill(PASSWORD);
  await page.locator('input[name="terms"]').check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL(/\/app\?bienvenue=1/);
}

export async function signIn(page: Page, email: string, password = PASSWORD, next?: string): Promise<void> {
  await page.goto(next ? `/connexion?next=${encodeURIComponent(next)}` : "/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/app") || url.pathname.startsWith("/admin"));
}

type Mail = { to: string; subject: string; text: string; sentAt: string };

/** Waits for the latest e-mail sent to `to` whose subject contains `subject`. */
export async function waitForMail(to: string, subject: string, after = 0): Promise<Mail> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const files = await readdir(E2E.outbox).catch(() => [] as string[]);
    const mails: Mail[] = [];
    for (const file of files.filter((f) => f.endsWith(".json"))) {
      const mail = JSON.parse(await readFile(join(E2E.outbox, file), "utf8")) as Mail;
      if (mail.to === to && mail.subject.includes(subject) && new Date(mail.sentAt).getTime() >= after) mails.push(mail);
    }
    mails.sort((a, b) => a.sentAt.localeCompare(b.sentAt));
    if (mails.length) return mails[mails.length - 1];
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`no e-mail "${subject}" for ${to}`);
}

export function linkIn(text: string): string {
  const match = text.match(/https?:\/\/\S+/);
  if (!match) throw new Error("no link in e-mail");
  return match[0];
}

export async function verifyEmail(page: Page, email: string): Promise<void> {
  const mail = await waitForMail(email, "confirmez votre adresse");
  await page.goto(linkIn(mail.text));
  await page.waitForURL(/\/app\?verifie=1/);
  await expect(page.getByText("Adresse e-mail confirmée")).toBeVisible();
}

/** A new, verified customer in its own browser context. */
export async function newCustomer(browser: Browser, label: string, options: { verify?: boolean } = {}) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = uniqueEmail(label);
  await signUp(page, email);
  if (options.verify !== false) await verifyEmail(page, email);
  return { context, page, email };
}

export async function newAdmin(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, E2E.adminEmail, E2E.adminPassword);
  return { context, page };
}

function manualForm(page: Page): Locator {
  return page.locator("form", { has: page.getByRole("button", { name: "Enregistrer la commande" }) });
}

/** Records an order through the admin form; returns the confirmation message. */
export async function recordPayment(
  admin: Page,
  input: { email: string; orderId?: string; amount?: string; currency?: string; status?: "paid" | "pending" | "failed" | "refunded" },
): Promise<string> {
  await admin.goto("/admin/paiements");
  const form = manualForm(admin);
  await form.getByLabel("Numéro de commande").fill(input.orderId ?? uniqueId("cmd"));
  await form.getByLabel("Adresse e-mail de l’acheteur").fill(input.email);
  await form.getByLabel("Montant payé").fill(input.amount ?? "19,99");
  await form.getByLabel("Devise").fill(input.currency ?? "EUR");
  await form.getByLabel("Statut").selectOption(input.status ?? "paid");
  await form.getByLabel("Date d’achat").fill(today());
  await form.getByLabel(/J’ai vérifié cette commande/).check();
  await form.getByRole("button", { name: "Enregistrer la commande" }).click();
  const message = form.locator('p[aria-live="polite"]');
  await expect(message).not.toBeEmpty();
  return normalize((await message.textContent()) ?? "");
}

/** Shifts every stored date of a user's access back, as if `days` had passed. */
export async function travelAccessBack(email: string, days: number): Promise<void> {
  const interval = `${days} days`;
  const { rows } = await db.query<{ id: string }>("select id from \"user\" where lower(email) = lower($1)", [email]);
  if (!rows[0]) throw new Error("unknown user");
  const userId = rows[0].id;
  await db.query("update access_grants set starts_at = starts_at - $2::interval, ends_at = ends_at - $2::interval where user_id = $1", [userId, interval]);
  await db.query(
    "update subscriptions set current_period_start = current_period_start - $2::interval, current_period_end = current_period_end - $2::interval where user_id = $1",
    [userId, interval],
  );
}

export async function runCron(page: Page, job: string) {
  return page.request.get(`/api/cron/${job}`, { headers: { authorization: `Bearer ${E2E.cronSecret}` } });
}
