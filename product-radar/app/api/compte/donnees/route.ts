import { errorJson, fileDate, jsonDownload } from "@/lib/http";
import { getCurrentSession } from "@/lib/session";
import { exportPersonalData } from "@/services/account";
import { audit } from "@/services/audit";
import { RateLimitError, enforceRateLimit } from "@/services/rate-limit";

/** Personal data export (GDPR access and portability), for the signed-in user only. */
export async function GET() {
  const current = await getCurrentSession();
  if (!current) return errorJson(401, "unauthenticated", "Connexion requise.");
  try {
    await enforceRateLimit(`data-export:${current.user.id}`, 5, 3600, "Cinq exports de données par heure au maximum.");
  } catch (error) {
    if (error instanceof RateLimitError) return errorJson(429, "rate_limited", error.message);
    throw error;
  }
  const data = await exportPersonalData(current.user.id);
  await audit({ id: current.user.id }, "account.data_exported", { type: "user", id: current.user.id });
  return jsonDownload(data, `product-radar-mes-donnees-${fileDate()}.json`);
}
