/**
 * Fixed-window rate limiting stored in PostgreSQL, so limits hold across
 * several server instances. Used for the contact form, AI analyses,
 * connector refreshes and exports (authentication has its own limiter).
 */
import { lt, sql } from "drizzle-orm";
import { db } from "@/database/client";
import { rateLimitBuckets } from "@/database/schema";

export class RateLimitError extends Error {
  constructor(
    message: string,
    readonly resetAt: Date,
  ) {
    super(message);
    this.name = "RateLimitError";
  }
}

export async function consumeRateLimit(key: string, limit: number, windowSeconds: number, now = new Date()) {
  const windowMs = windowSeconds * 1000;
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const [row] = await db
    .insert(rateLimitBuckets)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: rateLimitBuckets.key,
      set: {
        count: sql`case when ${rateLimitBuckets.windowStart} = excluded.window_start then ${rateLimitBuckets.count} + 1 else 1 end`,
        windowStart: sql`excluded.window_start`,
      },
    })
    .returning({ count: rateLimitBuckets.count });
  const resetAt = new Date(windowStart.getTime() + windowMs);
  return { allowed: row.count <= limit, remaining: Math.max(0, limit - row.count), resetAt };
}

export async function enforceRateLimit(key: string, limit: number, windowSeconds: number, message: string) {
  const result = await consumeRateLimit(key, limit, windowSeconds);
  if (!result.allowed) throw new RateLimitError(message, result.resetAt);
  return result;
}

/** Removes buckets whose window ended more than a day ago. */
export async function purgeRateLimitBuckets(now = new Date()) {
  const deleted = await db
    .delete(rateLimitBuckets)
    .where(lt(rateLimitBuckets.windowStart, new Date(now.getTime() - 2 * 86_400_000)))
    .returning({ key: rateLimitBuckets.key });
  return deleted.length;
}

/**
 * Client address for rate limiting. The first X-Forwarded-For entry is only
 * trustworthy behind a proxy that sets it (Netlify, Vercel, a reverse proxy).
 */
export function clientAddress(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip") || "unknown";
}
