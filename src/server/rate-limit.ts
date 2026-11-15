import "server-only";
import { Ratelimit, type Duration } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

/**
 * Rate limits: AI analyses (each one is a paid Claude call) and authentication attempts
 * (brute force, credential stuffing, mass sign-ups).
 *
 * Production uses Upstash Redis: serverless instances share no memory, so counters have to
 * live outside the process, and Upstash's HTTP API works where TCP connections do not
 * (Vercel functions, edge). The algorithm is a sliding window: no burst of 2×limit at the
 * window boundary as with a fixed counter.
 *
 * Without Upstash (local dev without Docker, tests), an in-memory window is used instead.
 * Each policy decides what happens in production when Upstash is missing or down:
 * - AI fails closed: no limiter means no AI, never unlimited paid calls;
 * - auth degrades to the per-instance memory window: weaker than a shared counter, but
 *   refusing every sign-in because Redis blinked would lock everyone out.
 */

export const AI_DAILY_LIMIT = 10;

type Policy = {
  prefix: string;
  limit: number;
  window: Duration;
  windowMs: number;
  /** Use the in-memory window in production too (when Upstash is not configured or fails). */
  memoryInProduction: boolean;
};

const POLICIES = {
  ai: {
    prefix: "hiretrack:ratelimit:ai",
    limit: AI_DAILY_LIMIT,
    window: "1 d",
    windowMs: 24 * 60 * 60 * 1000,
    memoryInProduction: false,
  },
  /** Per email: a password cannot be guessed faster than 10 tries per 15 minutes. */
  signInEmail: {
    prefix: "hiretrack:ratelimit:sign-in:email",
    limit: 10,
    window: "15 m",
    windowMs: 15 * 60 * 1000,
    memoryInProduction: true,
  },
  /** Per IP: one client spraying many accounts (credential stuffing). */
  signInIp: {
    prefix: "hiretrack:ratelimit:sign-in:ip",
    limit: 100,
    window: "15 m",
    windowMs: 15 * 60 * 1000,
    memoryInProduction: true,
  },
  /** Per IP: account creation is cheap to abuse (bcrypt CPU, junk rows). */
  signUpIp: {
    prefix: "hiretrack:ratelimit:sign-up:ip",
    limit: 30,
    window: "1 h",
    windowMs: 60 * 60 * 1000,
    memoryInProduction: true,
  },
} as const satisfies Record<string, Policy>;

export type RateLimitPolicy = keyof typeof POLICIES;

export type RateLimitDecision =
  | { status: "allowed"; remaining: number }
  | { status: "limited"; resetAt: Date }
  | { status: "unavailable" };

type LimiterResult = { success: boolean; remaining: number; reset: number };
type Limiter = (key: string) => Promise<LimiterResult>;

const redis =
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN })
    : null;

function createUpstashLimiter(client: Redis, policy: Policy): Limiter {
  const ratelimit = new Ratelimit({
    redis: client,
    limiter: Ratelimit.slidingWindow(policy.limit, policy.window),
    prefix: policy.prefix,
    // The library lets requests through when Redis is slow (fail open) unless this is 0.
    // Each policy chooses its own fallback below instead.
    timeout: 0,
    analytics: false,
  });
  return (key) => ratelimit.limit(key);
}

/**
 * Sliding log per key. Single-process only. The maps live on globalThis because Next.js
 * loads this module more than once (server actions and route handlers are bundled
 * separately, and hot reload re-evaluates it): module-level maps would give each copy its
 * own counter, letting a user exceed the limit.
 */
const globalForLimiter = globalThis as unknown as {
  rateLimitHits?: Map<string, Map<string, number[]>>;
};

function createMemoryLimiter(policy: Policy): Limiter {
  const all = (globalForLimiter.rateLimitHits ??= new Map<string, Map<string, number[]>>());
  let hits = all.get(policy.prefix);
  if (!hits) {
    hits = new Map<string, number[]>();
    all.set(policy.prefix, hits);
  }
  const store = hits;
  return async (key) => {
    const now = Date.now();
    const recent = (store.get(key) ?? []).filter((time) => time > now - policy.windowMs);
    const success = recent.length < policy.limit;
    if (success) recent.push(now);
    store.set(key, recent);
    const oldest = recent[0] ?? now;
    return {
      success,
      remaining: Math.max(0, policy.limit - recent.length),
      reset: oldest + policy.windowMs,
    };
  };
}

const isProduction = env.NODE_ENV === "production";

function createConsumer(policy: Policy): (key: string) => Promise<LimiterResult | null> {
  const upstash = redis ? createUpstashLimiter(redis, policy) : null;
  const memory = !isProduction || policy.memoryInProduction ? createMemoryLimiter(policy) : null;

  return async (key) => {
    if (upstash) {
      try {
        return await upstash(key);
      } catch (error) {
        if (!memory) throw error;
        logger.warn("Upstash unreachable, using the in-memory rate limiter", {
          prefix: policy.prefix,
          err: error,
        });
      }
    }
    return memory ? memory(key) : null;
  };
}

const consumers = Object.fromEntries(
  Object.entries(POLICIES).map(([name, policy]) => [name, createConsumer(policy)]),
) as Record<RateLimitPolicy, ReturnType<typeof createConsumer>>;

/** Counts one hit for `key` under `policy`, or says why it cannot be allowed. */
export async function consumeRateLimit(
  policy: RateLimitPolicy,
  key: string,
): Promise<RateLimitDecision> {
  try {
    const result = await consumers[policy](key);
    if (!result) return { status: "unavailable" };
    return result.success
      ? { status: "allowed", remaining: result.remaining }
      : { status: "limited", resetAt: new Date(result.reset) };
  } catch (error) {
    logger.error("Rate limiter failed", { policy, err: error });
    return { status: "unavailable" };
  }
}

/** Counts one AI analysis for the user, or says why it cannot run. */
export function consumeAiQuota(userId: string): Promise<RateLimitDecision> {
  return consumeRateLimit("ai", `user:${userId}`);
}

/** "3 minutes", "2 hours": how long until a limited client may try again. */
export function formatRetryDelay(resetAt: Date, now = Date.now()): string {
  const minutes = Math.max(1, Math.ceil((resetAt.getTime() - now) / 60_000));
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.ceil(minutes / 60);
  return `${hours} hour${hours === 1 ? "" : "s"}`;
}
