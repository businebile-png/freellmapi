/**
 * Scheduled automations. Each run is recorded in job_runs. A failed run is
 * retried right away with backoff, up to maxAttempts, each attempt linked to
 * the first one; an administrator can also re-run a job from the admin space.
 */
import { and, desc, eq, gt, lt } from "drizzle-orm";
import { db } from "@/database/client";
import { apiCache, auditLogs, contactMessages, jobRuns, productViews, session, verification } from "@/database/schema";
import { audit, type AuditActor } from "@/services/audit";
import { expireDueSubscriptions } from "@/services/billing/billing-service";
import { refreshAllConnectors } from "@/services/connectors";
import { purgeRateLimitBuckets } from "@/services/rate-limit";
import { recomputeAllScores } from "@/services/scoring";

export const JOB_KEYS = ["expire_subscriptions", "recompute_scores", "refresh_connectors", "purge"] as const;
export type JobKey = (typeof JOB_KEYS)[number];

export const JOBS: Record<JobKey, { label: string; description: string; schedule: string; maxAttempts: number; run: () => Promise<unknown> }> = {
  expire_subscriptions: {
    label: "Fin des accès arrivés à échéance",
    description: "Passe en « Expiré » les accès dont les 30 jours sont écoulés. Le contrôle d’accès vérifie de toute façon les dates à chaque requête.",
    schedule: "Toutes les heures",
    maxAttempts: 3,
    run: () => expireDueSubscriptions(),
  },
  recompute_scores: {
    label: "Recalcul des scores",
    description: "Recalcule tous les scores (la fraîcheur des données compte dans le score). Chaque saisie ou import recalcule déjà le produit concerné.",
    schedule: "Chaque jour",
    maxAttempts: 2,
    run: () => recomputeAllScores(),
  },
  refresh_connectors: {
    label: "Actualisation des connecteurs",
    description: "Interroge les API autorisées et configurées (Wikipédia, eBay) pour les produits réels qui ont un article ou une requête.",
    schedule: "Chaque jour",
    maxAttempts: 2,
    run: () => refreshAllConnectors(),
  },
  purge: {
    label: "Nettoyage technique",
    description: "Supprime le cache d’API expiré, les compteurs de limitation anciens, les sessions et jetons expirés, l’historique de consultation de plus de 180 jours, ainsi que le journal d’audit et les messages de contact de plus de 12 mois (durée annoncée dans la politique de confidentialité).",
    schedule: "Chaque jour",
    maxAttempts: 2,
    run: () => purgeTechnicalData(),
  },
};

export function isJobKey(value: string): value is JobKey {
  return (JOB_KEYS as readonly string[]).includes(value);
}

export async function purgeTechnicalData(now = new Date()) {
  const cache = await db.delete(apiCache).where(lt(apiCache.expiresAt, now)).returning({ key: apiCache.key });
  const buckets = await purgeRateLimitBuckets(now);
  const sessions = await db.delete(session).where(lt(session.expiresAt, now)).returning({ id: session.id });
  const tokens = await db.delete(verification).where(lt(verification.expiresAt, now)).returning({ id: verification.id });
  const views = await db
    .delete(productViews)
    .where(lt(productViews.viewedAt, new Date(now.getTime() - 180 * 86_400_000)))
    .returning({ id: productViews.id });
  // Retention announced in the privacy policy: 12 months for logs and contact messages.
  const yearAgo = new Date(now.getTime() - 365 * 86_400_000);
  const logs = await db.delete(auditLogs).where(lt(auditLogs.createdAt, yearAgo)).returning({ id: auditLogs.id });
  const messages = await db.delete(contactMessages).where(lt(contactMessages.createdAt, yearAgo)).returning({ id: contactMessages.id });
  return {
    cache: cache.length,
    rateLimitBuckets: buckets,
    sessions: sessions.length,
    verificationTokens: tokens.length,
    productViews: views.length,
    auditLogs: logs.length,
    contactMessages: messages.length,
  };
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type JobRunSummary = { job: JobKey; status: "succeeded" | "failed" | "already_running"; attempts: number; runIds: string[]; result?: unknown; error?: string };

export async function runJob(
  job: JobKey,
  triggeredBy: string,
  options: { actor?: AuditActor; sleep?: (ms: number) => Promise<void>; override?: () => Promise<unknown> } = {},
): Promise<JobRunSummary> {
  const definition = JOBS[job];
  const sleep = options.sleep ?? defaultSleep;
  const [running] = await db
    .select({ id: jobRuns.id })
    .from(jobRuns)
    .where(and(eq(jobRuns.job, job), eq(jobRuns.status, "running"), gt(jobRuns.startedAt, new Date(Date.now() - 15 * 60_000))))
    .limit(1);
  if (running) return { job, status: "already_running", attempts: 0, runIds: [] };

  const runIds: string[] = [];
  let firstId: string | null = null;
  let lastError = "";
  for (let attempt = 1; attempt <= definition.maxAttempts; attempt += 1) {
    const startedAt = new Date();
    const [run]: { id: string }[] = await db
      .insert(jobRuns)
      .values({ job, status: "running", attempt, maxAttempts: definition.maxAttempts, triggeredBy, retryOf: firstId, startedAt })
      .returning({ id: jobRuns.id });
    firstId ??= run.id;
    runIds.push(run.id);
    try {
      const result = await (options.override ?? definition.run)();
      const finishedAt = new Date();
      await db
        .update(jobRuns)
        .set({ status: "succeeded", finishedAt, durationMs: finishedAt.getTime() - startedAt.getTime(), result: (result ?? null) as object | null })
        .where(eq(jobRuns.id, run.id));
      if (options.actor) await audit(options.actor, "job.run", { type: "job", id: job }, { attempt, status: "succeeded" });
      return { job, status: "succeeded", attempts: attempt, runIds, result };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      const finishedAt = new Date();
      await db
        .update(jobRuns)
        .set({ status: "failed", finishedAt, durationMs: finishedAt.getTime() - startedAt.getTime(), error: lastError.slice(0, 2000) })
        .where(eq(jobRuns.id, run.id));
      console.error(`[job:${job}] attempt ${attempt}/${definition.maxAttempts} failed: ${lastError}`);
      if (attempt < definition.maxAttempts) await sleep(1000 * 2 ** (attempt - 1));
    }
  }
  if (options.actor) await audit(options.actor, "job.run", { type: "job", id: job }, { status: "failed" });
  return { job, status: "failed", attempts: definition.maxAttempts, runIds, error: lastError };
}

export async function listJobRuns(job?: JobKey, limit = 50) {
  const query = db.select().from(jobRuns).orderBy(desc(jobRuns.startedAt)).limit(limit);
  return job ? query.where(eq(jobRuns.job, job)) : query;
}

export async function lastRunByJob() {
  const runs = await db.selectDistinctOn([jobRuns.job]).from(jobRuns).orderBy(jobRuns.job, desc(jobRuns.startedAt));
  return new Map(runs.map((r) => [r.job, r]));
}
