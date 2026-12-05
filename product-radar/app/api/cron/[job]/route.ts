import { bearerMatches, errorJson } from "@/lib/http";
import { env } from "@/lib/env";
import { isJobKey, runJob } from "@/services/jobs";

export const maxDuration = 300;

/**
 * Scheduled automations, called by the hosting scheduler with
 * "Authorization: Bearer <CRON_SECRET>". Each run is recorded with its
 * attempts in the automation history of the admin area.
 */
async function handle(request: Request, { params }: { params: Promise<{ job: string }> }) {
  const secret = env().CRON_SECRET;
  if (!secret) return errorJson(503, "not_configured", "CRON_SECRET n’est pas configuré.");
  if (!bearerMatches(request, secret)) return errorJson(401, "unauthorized", "Jeton invalide.");
  const { job } = await params;
  if (!isJobKey(job)) return errorJson(404, "unknown_job", "Automatisation inconnue.");
  const summary = await runJob(job, "cron");
  const status = summary.status === "failed" ? 500 : 200;
  return Response.json(summary, { status, headers: { "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
