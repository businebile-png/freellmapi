import { ZodError } from "zod";
import { bearerMatches, errorJson } from "@/lib/http";
import { env } from "@/lib/env";
import { importBeaconsOrders } from "@/services/admin";

const MAX_BYTES = 1_000_000;

/**
 * Assisted import of Beacons orders exported by the owner (or by a tool the
 * owner controls), protected by BEACONS_IMPORT_TOKEN. Each order is checked
 * on the server against the offer (amount, currency, unique order ID) before
 * any access is opened. This is not a Beacons webhook: Beacons does not call
 * this route by itself.
 */
export async function POST(request: Request) {
  const token = env().BEACONS_IMPORT_TOKEN;
  if (!token) return errorJson(503, "not_configured", "BEACONS_IMPORT_TOKEN n’est pas configuré.");
  if (!bearerMatches(request, token)) return errorJson(401, "unauthorized", "Jeton invalide.");
  const text = await request.text();
  if (text.length > MAX_BYTES) return errorJson(413, "too_large", "Corps de requête trop volumineux (1 Mo au maximum).");
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return errorJson(400, "invalid_json", "JSON invalide.");
  }
  try {
    const outcomes = await importBeaconsOrders(payload, null);
    return Response.json(
      {
        processed: outcomes.length,
        results: outcomes.map((o) => ({
          orderId: o.orderId,
          duplicate: o.result?.duplicate ?? false,
          activation: o.result?.activation?.outcome ?? null,
          error: o.error ?? null,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof ZodError) return errorJson(400, "invalid_payload", error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
    throw error;
  }
}
