/**
 * Server environment, validated once on first use. Secrets only come from the
 * environment (never from the repository); see .env.example for each value.
 */
import { z } from "zod";

const optionalSecret = z
  .string()
  .trim()
  .transform((value) => (value === "" ? undefined : value))
  .pipe(z.string().min(32).optional())
  .optional();

const optionalText = z
  .string()
  .trim()
  .transform((value) => (value === "" ? undefined : value))
  .optional();

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must contain at least 32 characters"),
  APP_URL: z.url().transform((value) => value.replace(/\/+$/, "")),
  /** Bearer token required by /api/cron/* (scheduled automations). */
  CRON_SECRET: optionalSecret,
  /** Bearer token required by the assisted Beacons order import API. */
  BEACONS_IMPORT_TOKEN: optionalSecret,
  /** Optional: enables the generative mode of the AI analyst (paid API). */
  ANTHROPIC_API_KEY: optionalText,
  /** Optional: Claude model identifier used by the generative mode. */
  AI_MODEL: optionalText,
  /** Optional: eBay Browse API application keys (marketplace connector). */
  EBAY_CLIENT_ID: optionalText,
  EBAY_CLIENT_SECRET: optionalText,
  EBAY_MARKETPLACE_ID: z.string().default("EBAY_FR"),
  /** Optional: SMTP connection string for transactional e-mails. */
  SMTP_URL: optionalText,
  MAIL_FROM: optionalText,
  SUPPORT_EMAIL: optionalText,
  /** Contact shown in the User-Agent of public API requests. */
  CONNECTOR_CONTACT_URL: optionalText,
  /** Public Beacons product page; the "buy" buttons stay hidden until it is set. */
  BEACONS_PRODUCT_URL: optionalText.pipe(z.url().startsWith("https://").optional()),
  /** Activation delay announced to buyers, e.g. "sous 24 heures ouvrées". */
  ACTIVATION_DELAY_TEXT: optionalText,
  /** Legal notices (publisher identity, host, mediator): set by the owner, never committed. */
  LEGAL_PUBLISHER_NAME: optionalText,
  LEGAL_PUBLISHER_STATUS: optionalText,
  LEGAL_PUBLISHER_ADDRESS: optionalText,
  LEGAL_SIRET: optionalText,
  LEGAL_DIRECTOR: optionalText,
  LEGAL_VAT_MENTION: optionalText,
  LEGAL_MEDIATOR_NAME: optionalText,
  LEGAL_MEDIATOR_URL: optionalText,
  LEGAL_HOST_NAME: optionalText,
  LEGAL_HOST_ADDRESS: optionalText,
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Invalid server environment:\n- ${issues.join("\n- ")}`);
  }
  cached = parsed.data;
  return cached;
}

/** Test helper: forget the cached values after process.env changes. */
export function resetEnvCache(): void {
  cached = undefined;
}

export const isProduction = () => env().NODE_ENV === "production";

export function aiGenerativeConfig(): { apiKey: string; model: string } | null {
  const { ANTHROPIC_API_KEY, AI_MODEL } = env();
  return ANTHROPIC_API_KEY && AI_MODEL ? { apiKey: ANTHROPIC_API_KEY, model: AI_MODEL } : null;
}

/** Purchase link, only when the owner has published the Beacons product. */
export function purchaseUrl(): string | null {
  return env().BEACONS_PRODUCT_URL ?? null;
}

/** Announced activation delay; without a decision, no duration is promised. */
export function activationDelayText(): string {
  return env().ACTIVATION_DELAY_TEXT ?? "dès que la commande a été vérifiée";
}
