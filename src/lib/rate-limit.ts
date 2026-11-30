import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";

export interface RateLimitOptions {
  failOpen?: boolean;
  queryRawFn?: (
    id: string,
    key: string,
    expiresAt: Date,
  ) => Promise<Array<{ count: number; expiresAt: Date }>>;
}

async function defaultRateLimitQuery(
  id: string,
  key: string,
  windowMs: number,
  emissionMs: number,
): Promise<Array<{ count: number; expiresAt: Date }>> {
  // Atomic GCRA (Generic Cell Rate Algorithm / continuous sliding-rate limiter):
  // "expiresAt" stores the theoretical arrival time (TAT). Each allowed request
  // advances TAT by emissionMs = windowMs / limit; burst tolerance equals windowMs,
  // eliminating 2x fixed-window boundary bursts across window edges.
  return prisma.$queryRaw<Array<{ count: number; expiresAt: Date }>>`
    INSERT INTO "RateLimit" ("id", "key", "count", "expiresAt", "createdAt", "updatedAt")
    VALUES (
      ${id},
      ${key},
      1,
      NOW() + (${emissionMs} * INTERVAL '1 millisecond'),
      NOW(),
      NOW()
    )
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN GREATEST("RateLimit"."expiresAt", NOW()) + (${emissionMs} * INTERVAL '1 millisecond')
             <= NOW() + (${windowMs} * INTERVAL '1 millisecond')
        THEN LEAST(
          999999,
          GREATEST(
            1,
            CEIL(
              EXTRACT(
                EPOCH FROM (
                  GREATEST("RateLimit"."expiresAt", NOW()) + (${emissionMs} * INTERVAL '1 millisecond') - NOW()
                )
              ) * 1000.0 / ${emissionMs}
            )::int
          )
        )
        ELSE 999999
      END,
      "expiresAt" = CASE
        WHEN GREATEST("RateLimit"."expiresAt", NOW()) + (${emissionMs} * INTERVAL '1 millisecond')
             <= NOW() + (${windowMs} * INTERVAL '1 millisecond')
        THEN GREATEST("RateLimit"."expiresAt", NOW()) + (${emissionMs} * INTERVAL '1 millisecond')
        ELSE "RateLimit"."expiresAt"
      END,
      "updatedAt" = NOW()
    RETURNING "count", "expiresAt"
  `;
}

/**
 * Atomic database-backed GCRA sliding-rate limiter.
 * Fails closed by default on database errors to protect sensitive endpoints.
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
  options?: RateLimitOptions,
): Promise<{ allowed: boolean; retryAfter?: number }> {
  const failOpen = options?.failOpen ?? false;
  const runQuery = options?.queryRawFn;

  try {
    const now = Date.now();
    const safeLimit = Math.max(1, Math.floor(limit));
    const safeWindowSec = Math.max(1, windowSeconds);
    const windowMs = safeWindowSec * 1000;
    const emissionMs = Math.max(1, Math.ceil(windowMs / safeLimit));
    const expiresAt = new Date(now + windowMs);
    const id = randomUUID();

    const rows = runQuery
      ? await runQuery(id, key, expiresAt)
      : await defaultRateLimitQuery(id, key, windowMs, emissionMs);
    const row = rows[0];
    if (!row) {
      return failOpen ? { allowed: true } : { allowed: false, retryAfter: 60 };
    }

    if (row.count > safeLimit) {
      const remainingMs = runQuery
        ? new Date(row.expiresAt).getTime() - now
        : new Date(row.expiresAt).getTime() + emissionMs - (now + windowMs);
      const remainingSeconds = Math.ceil(remainingMs / 1000);
      return { allowed: false, retryAfter: Math.max(1, remainingSeconds) };
    }

    return { allowed: true };
  } catch {
    if (failOpen) {
      return { allowed: true };
    }
    return { allowed: false, retryAfter: Math.min(60, Math.max(5, windowSeconds)) };
  }
}

export async function clearRateLimit(key: string): Promise<void> {
  try {
    await prisma.rateLimit.deleteMany({ where: { key } });
  } catch {
    // Ignore if record does not exist
  }
}
