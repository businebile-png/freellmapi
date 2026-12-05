"use server";

/**
 * Authentication server actions. They call Better Auth on the server
 * (`auth.api.*`), so the session cookie is set by the response of the action
 * itself. Calls made this way skip Better Auth's HTTP rate limiter, hence the
 * explicit limits below (per address and per e-mail), stored in PostgreSQL.
 */
import { APIError } from "better-auth/api";
import { count, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/database/client";
import { user as userTable } from "@/database/schema";
import { failure, field, success, toActionError, type ActionResult } from "@/lib/action-result";
import { getAuth } from "@/lib/auth";
import { requireUser, roleOf } from "@/lib/session";
import { audit } from "@/services/audit";
import { clientAddress, enforceRateLimit } from "@/services/rate-limit";

const PASSWORD_MIN = 10;
const PASSWORD_MAX = 128;

/** Test switch shared with Better Auth's own limiter; never set it in production. */
const limitsEnabled = () => process.env.AUTH_RATE_LIMIT !== "off";

async function limit(key: string, max: number, windowSeconds: number, message: string) {
  if (limitsEnabled()) await enforceRateLimit(key, max, windowSeconds, message);
}

/** Only same-site relative paths are accepted as a destination after sign-in. */
function safeNext(value: string, fallback = "/app"): string {
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (value.startsWith("/api/")) return fallback;
  return value;
}

const AUTH_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Adresse e-mail ou mot de passe incorrect.",
  INVALID_PASSWORD: "Mot de passe incorrect.",
  INVALID_EMAIL: "Adresse e-mail invalide.",
  PASSWORD_TOO_SHORT: `Le mot de passe doit contenir au moins ${PASSWORD_MIN} caractères.`,
  PASSWORD_TOO_LONG: `Le mot de passe doit contenir au plus ${PASSWORD_MAX} caractères.`,
  USER_ALREADY_EXISTS: "Impossible de créer un compte avec cette adresse. Si vous avez déjà un compte, connectez-vous ou réinitialisez votre mot de passe.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "Impossible de créer un compte avec cette adresse. Si vous avez déjà un compte, connectez-vous ou réinitialisez votre mot de passe.",
  INVALID_TOKEN: "Ce lien a expiré ou a déjà servi. Faites une nouvelle demande.",
  SESSION_EXPIRED: "Pour des raisons de sécurité, reconnectez-vous puis recommencez.",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "Aucun mot de passe n’est associé à ce compte.",
  FAILED_TO_CREATE_USER: "Le compte n’a pas pu être créé. Réessayez dans un instant.",
};

function authError(error: unknown): ActionResult {
  if (error instanceof APIError) {
    const code = typeof error.body?.code === "string" ? error.body.code : "";
    if (AUTH_MESSAGES[code]) return failure(AUTH_MESSAGES[code]);
    if (error.status === "TOO_MANY_REQUESTS") return failure("Trop de tentatives. Patientez quelques minutes avant de réessayer.");
    console.error("[auth] unexpected Better Auth error", code || error.status);
    return failure("L’opération n’a pas abouti. Réessayez dans un instant.");
  }
  return toActionError(error);
}

const emailSchema = z.email("Adresse e-mail invalide.").max(254, "Adresse e-mail trop longue.");
const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Le mot de passe doit contenir au moins ${PASSWORD_MIN} caractères.`)
  .max(PASSWORD_MAX, `Le mot de passe doit contenir au plus ${PASSWORD_MAX} caractères.`);

/* --------------------------------------------------------------- sign in -- */

export async function signInAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const email = field(form, "email").toLowerCase();
  const password = typeof form.get("password") === "string" ? String(form.get("password")) : "";
  const next = safeNext(field(form, "next"));
  if (!email || !password) return failure("Saisissez votre adresse e-mail et votre mot de passe.");
  try {
    const requestHeaders = await headers();
    await limit(`signin:ip:${clientAddress(requestHeaders)}`, 30, 600, "Trop de tentatives de connexion depuis cette adresse. Patientez dix minutes.");
    await limit(`signin:email:${email}`, 10, 600, "Trop de tentatives pour ce compte. Patientez dix minutes ou réinitialisez votre mot de passe.");
    await getAuth().api.signInEmail({ body: { email, password, rememberMe: true }, headers: requestHeaders });
  } catch (error) {
    return authError(error);
  }
  redirect(next);
}

/* --------------------------------------------------------------- sign up -- */

const signUpSchema = z
  .object({
    name: z.string().trim().min(2, "Indiquez un nom d’au moins 2 caractères.").max(80, "Nom trop long (80 caractères au plus)."),
    email: emailSchema,
    password: passwordSchema,
    confirm: z.string(),
    terms: z.literal("on", { error: "Acceptez les conditions d’utilisation et la politique de confidentialité pour créer un compte." }),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Les deux mots de passe ne sont pas identiques." });

export async function signUpAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const input = signUpSchema.parse({
      name: field(form, "name"),
      email: field(form, "email").toLowerCase(),
      password: String(form.get("password") ?? ""),
      confirm: String(form.get("confirm") ?? ""),
      terms: form.get("terms") ?? undefined,
    });
    const requestHeaders = await headers();
    await limit(`signup:ip:${clientAddress(requestHeaders)}`, 5, 3600, "Trop de créations de compte depuis cette adresse. Réessayez dans une heure.");
    await getAuth().api.signUpEmail({
      body: { name: input.name, email: input.email, password: input.password, callbackURL: "/app?verifie=1" },
      headers: requestHeaders,
    });
  } catch (error) {
    return authError(error);
  }
  redirect("/app?bienvenue=1");
}

/* -------------------------------------------------------- password reset -- */

const RESET_SENT =
  "Si un compte correspond à cette adresse, un e-mail contenant un lien de réinitialisation vient d’être envoyé. Le lien est valable une heure.";

export async function requestPasswordResetAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = emailSchema.safeParse(field(form, "email").toLowerCase());
  if (!parsed.success) return failure("Adresse e-mail invalide.", { email: "Adresse e-mail invalide." });
  try {
    const requestHeaders = await headers();
    await limit(`reset:ip:${clientAddress(requestHeaders)}`, 10, 900, "Trop de demandes depuis cette adresse. Patientez quinze minutes.");
    await limit(`reset:email:${parsed.data}`, 3, 3600, "Trop de demandes pour cette adresse. Patientez une heure ou contactez le support.");
    await getAuth().api.requestPasswordReset({ body: { email: parsed.data, redirectTo: "/reinitialiser" }, headers: requestHeaders });
  } catch (error) {
    const result = authError(error);
    // Only rate-limit messages are shown; anything else stays neutral.
    if (/Trop de/.test(result.message)) return result;
  }
  return success(RESET_SENT);
}

const resetSchema = z
  .object({ token: z.string().min(1, "Lien de réinitialisation incomplet."), password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Les deux mots de passe ne sont pas identiques." });

export async function resetPasswordAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const input = resetSchema.parse({
      token: field(form, "token"),
      password: String(form.get("password") ?? ""),
      confirm: String(form.get("confirm") ?? ""),
    });
    const requestHeaders = await headers();
    await limit(`reset-confirm:ip:${clientAddress(requestHeaders)}`, 10, 900, "Trop de tentatives. Patientez quinze minutes.");
    await getAuth().api.resetPassword({ body: { newPassword: input.password, token: input.token }, headers: requestHeaders });
  } catch (error) {
    return authError(error);
  }
  redirect("/connexion?reinitialise=1");
}

/* ---------------------------------------------------------- verification -- */

export async function resendVerificationAction(_: ActionResult): Promise<ActionResult> {
  try {
    const current = await requireUser("/app/compte");
    if (current.emailVerified) return success("Votre adresse e-mail est déjà confirmée.");
    await limit(`verify:${current.id}`, 3, 900, "Trois envois maximum par quart d’heure. Vérifiez aussi vos courriers indésirables.");
    await getAuth().api.sendVerificationEmail({ body: { email: current.email, callbackURL: "/app?verifie=1" }, headers: await headers() });
    return success(`Un nouveau lien de confirmation a été envoyé à ${current.email}. Il est valable 24 heures.`);
  } catch (error) {
    return authError(error);
  }
}

/* --------------------------------------------------------------- session -- */

export async function signOutAction(): Promise<void> {
  try {
    await getAuth().api.signOut({ headers: await headers() });
  } catch {
    // Session already gone: the user is signed out either way.
  }
  redirect("/connexion?deconnecte=1");
}

export async function revokeOtherSessionsAction(_: ActionResult): Promise<ActionResult> {
  try {
    const current = await requireUser("/app/compte");
    await getAuth().api.revokeOtherSessions({ headers: await headers() });
    await audit({ id: current.id }, "auth.sessions_revoked", { type: "user", id: current.id });
    return success("Les autres sessions ont été fermées. Cet appareil reste connecté.");
  } catch (error) {
    return authError(error);
  }
}

/* --------------------------------------------------------------- account -- */

const nameSchema = z.string().trim().min(2, "Indiquez un nom d’au moins 2 caractères.").max(80, "Nom trop long (80 caractères au plus).");

export async function updateNameAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    await requireUser("/app/compte");
    const name = nameSchema.parse(field(form, "name"));
    await getAuth().api.updateUser({ body: { name }, headers: await headers() });
    return success("Nom mis à jour.");
  } catch (error) {
    return authError(error);
  }
}

const changePasswordSchema = z
  .object({ current: z.string().min(1, "Saisissez votre mot de passe actuel."), password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Les deux mots de passe ne sont pas identiques." })
  .refine((v) => v.password !== v.current, { path: ["password"], message: "Choisissez un mot de passe différent de l’actuel." });

export async function changePasswordAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const current = await requireUser("/app/compte");
    const input = changePasswordSchema.parse({
      current: String(form.get("current") ?? ""),
      password: String(form.get("password") ?? ""),
      confirm: String(form.get("confirm") ?? ""),
    });
    await limit(`password-change:${current.id}`, 5, 900, "Trop de tentatives. Patientez quinze minutes.");
    await getAuth().api.changePassword({
      body: { currentPassword: input.current, newPassword: input.password, revokeOtherSessions: true },
      headers: await headers(),
    });
    await audit({ id: current.id }, "auth.password_changed", { type: "user", id: current.id });
    return success("Mot de passe modifié. Les autres sessions ont été fermées.");
  } catch (error) {
    return authError(error);
  }
}

export async function deleteAccountAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const current = await requireUser("/app/compte");
    if (field(form, "confirmation") !== "SUPPRIMER") {
      return failure("Saisissez SUPPRIMER en majuscules pour confirmer.", { confirmation: "Saisissez SUPPRIMER en majuscules." });
    }
    const password = String(form.get("password") ?? "");
    if (!password) return failure("Saisissez votre mot de passe pour confirmer.", { password: "Mot de passe requis." });
    await limit(`delete-account:${current.id}`, 5, 900, "Trop de tentatives. Patientez quinze minutes.");
    if (roleOf(current) === "admin") {
      const [{ admins }] = await db.select({ admins: count() }).from(userTable).where(eq(userTable.role, "admin"));
      if (admins <= 1) return failure("Vous êtes le seul administrateur : nommez d’abord un autre administrateur.");
    }
    await getAuth().api.deleteUser({ body: { password }, headers: await headers() });
    // Recorded after the deletion succeeded; the row keeps the former identifier only.
    await audit(null, "auth.account_deleted", { type: "user", id: current.id });
  } catch (error) {
    return authError(error);
  }
  redirect("/?compte-supprime=1");
}
