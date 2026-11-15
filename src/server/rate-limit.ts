import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

/**
 * Per-user quota on AI analyses (each one is a paid Claude call).
 *
 * Production uses Upstash Redis: serverless instances share no memory, so the counter has to
 * live outside the process, and Upstash's HTTP API works where TCP connections do not
 * (Vercel functions, edge). The algorithm is a sliding window: no burst of 2×limit around
 * midnight as with a fixed daily counter.
 *
 * Without Upstash (local dev without Docker, tests), an in-memory window is used instead.
 * In production that fallback is refused: no limiter means no AI, never unlimited AI.
 */

export const AI_DAILY_LIMIT = 10;
const WINDOW_MS = 24 * 60 * 60 * 1000;

export type RateLimitDecision =
  | { status: "allowed"; remaining: number }
  | { status: "limited"; resetAt: Date }
  | { status: "unavailable" };

type Limiter = (key: string) => Promise<{ success: boolean; remaining: number; reset: number }>;

function createUpstashLimiter(url: string, token: string): Limiter {
  const ratelimit = new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(AI_DAILY_LIMIT, "1 d"),
    prefix: "postulo:ratelimit:ai",
    // The library lets requests through when Redis is slow (fail open) unless this is 0.
    // For a paid API we prefer failing closed: the caller sees an error, not a free pass.
    timeout: 0,
    analytics: false,
  });
  return (key) => ratelimit.limit(key);
}

/**
 * Sliding log per key. Single-process only: good enough for development, never for prod.
 * The map lives on globalThis because Next.js loads this module more than once (server actions
 * and route handlers are bundled separately, and hot reload re-evaluates it): a module-level
 * map would give each copy its own counter, letting a user exceed the quota.
 */
const globalForLimiter = globalThis as unknown as { aiQuotaHits?: Map<string, number[]> };

function createMemoryLimiter(): Limiter {
  const hits = (globalForLimiter.aiQuotaHits ??= new Map<string, number[]>());
  return async (key) => {
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((time) => time > now - WINDOW_MS);
    const success = recent.length < AI_DAILY_LIMIT;
    if (success) recent.push(now);
    hits.set(key, recent);
    const oldest = recent[0] ?? now;
    return {
      success,
      remaining: Math.max(0, AI_DAILY_LIMIT - recent.length),
      reset: oldest + WINDOW_MS,
    };
  };
}

const isProduction = env.NODE_ENV === "production";
const upstash =
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? createUpstashLimiter(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN)
    : null;
const memory = isProduction ? null : createMemoryLimiter();

async function consume(key: string) {
  if (upstash) {
    try {
      return await upstash(key);
    } catch (error) {
      if (!memory) throw error;
      logger.warn("Upstash unreachable, using the in-memory rate limiter (dev only)", {
        err: error,
      });
    }
  }
  if (memory) return memory(key);
  return null;
}

/** Counts one AI analysis for the user, or says why it cannot run. */
export async function consumeAiQuota(userId: string): Promise<RateLimitDecision> {
  try {
    const result = await consume(`user:${userId}`);
    if (!result) return { status: "unavailable" };
    return result.success
      ? { status: "allowed", remaining: result.remaining }
      : { status: "limited", resetAt: new Date(result.reset) };
  } catch (error) {
    logger.error("Rate limiter failed", { err: error });
    return { status: "unavailable" };
  }
}
