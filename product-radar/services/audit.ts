import { db, type Executor } from "@/database/client";
import { auditLogs } from "@/database/schema";

export type AuditActor = { id: string; role?: string | null } | null;

/**
 * Appends an entry to the audit log. Metadata must never contain secrets,
 * passwords or full payment details: callers pass identifiers and summaries.
 */
export async function audit(
  actor: AuditActor,
  action: string,
  target: { type?: string; id?: string | null } = {},
  metadata: Record<string, unknown> = {},
  executor: Executor = db,
): Promise<void> {
  await executor.insert(auditLogs).values({
    actorId: actor?.id ?? null,
    actorRole: actor?.role ?? (actor ? "user" : "system"),
    action,
    targetType: target.type ?? null,
    targetId: target.id ?? null,
    metadata,
  });
}
