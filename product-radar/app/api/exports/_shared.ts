import { premiumUserForApi } from "@/lib/session";
import { errorJson } from "@/lib/http";
import { RateLimitError, enforceRateLimit } from "@/services/rate-limit";

/** Premium session plus a per-user export limit (60 files per hour). */
export async function exportUser(): Promise<{ userId: string } | { error: Response }> {
  const auth = await premiumUserForApi();
  if ("error" in auth) return auth;
  try {
    await enforceRateLimit(`export:${auth.user.id}`, 60, 3600, "Limite de 60 exports par heure atteinte.");
  } catch (error) {
    if (error instanceof RateLimitError) return { error: errorJson(429, "rate_limited", error.message) };
    throw error;
  }
  return { userId: auth.user.id };
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
