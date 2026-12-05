/**
 * Better Auth configuration (e-mail and password). Created lazily so that
 * importing a route during `next build` does not require secrets.
 *
 * Security choices:
 * - passwords hashed by Better Auth (scrypt), 10 to 128 characters;
 * - session cookies are httpOnly, SameSite=Lax and Secure in production;
 * - no session cookie cache: a suspension or role change applies to the next
 *   request;
 * - rate limits stored in PostgreSQL so they hold across server instances.
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/database/client";
import { account, rateLimit, session, user, verification } from "@/database/schema";
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mailer";
import { onEmailVerified, onUserCreated } from "@/services/billing/billing-service";
import { audit } from "@/services/audit";

function createAuth() {
  const e = env();
  const production = e.NODE_ENV === "production";
  return betterAuth({
    appName: "PRODUCT RADAR",
    baseURL: e.APP_URL,
    secret: e.BETTER_AUTH_SECRET,
    trustedOrigins: [e.APP_URL],
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: { user, session, account, verification, rateLimit },
    }),
    user: {
      // Account deletion (GDPR); the password is required to confirm.
      deleteUser: { enabled: true },
      additionalFields: {
        role: { type: "string", required: false, defaultValue: "user", input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user: target, url }) => {
        await sendMail({
          to: target.email,
          subject: "PRODUCT RADAR : réinitialisation du mot de passe",
          text: `Bonjour,\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable une heure) :\n${url}\n\nSi vous n’êtes pas à l’origine de cette demande, ignorez ce message.`,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user: target, url }) => {
        await sendMail({
          to: target.email,
          subject: "PRODUCT RADAR : confirmez votre adresse e-mail",
          text: `Bonjour,\n\nConfirmez votre adresse e-mail en ouvrant ce lien (valable 24 heures) :\n${url}\n\nLa confirmation permet d’activer automatiquement un accès Premium acheté avec cette adresse.`,
        });
      },
      afterEmailVerification: async (verified) => {
        await audit({ id: verified.id }, "auth.email_verified", { type: "user", id: verified.id });
        await onEmailVerified({ id: verified.id, email: verified.email });
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      enabled: process.env.AUTH_RATE_LIMIT !== "off",
      storage: "database",
      modelName: "rateLimit",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-up/email": { window: 60, max: 5 },
        "/request-password-reset": { window: 300, max: 3 },
        "/send-verification-email": { window: 300, max: 3 },
      },
    },
    advanced: {
      useSecureCookies: production,
      ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (created) => {
            await audit({ id: created.id }, "auth.user_registered", { type: "user", id: created.id });
            await onUserCreated({ id: created.id, email: created.email, emailVerified: created.emailVerified });
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as { radarAuth?: Auth };

export function getAuth(): Auth {
  globalForAuth.radarAuth ??= createAuth();
  return globalForAuth.radarAuth;
}

export type AuthSession = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;
export type SessionUser = AuthSession["user"];
