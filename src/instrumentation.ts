import * as Sentry from "@sentry/nextjs";

/**
 * Runs once when a Next.js server runtime starts.
 * - Node.js: validates the environment at boot (fail fast, rather than on the first request
 *   that happens to touch a variable), then starts Sentry.
 * - Edge (middleware): starts Sentry only; env.ts is Node-only.
 * Sentry stays disabled when SENTRY_DSN is empty (local development, CI, forks).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { env } = await import("@/lib/env");
    Sentry.init({
      dsn: env.SENTRY_DSN,
      enabled: Boolean(env.SENTRY_DSN),
      environment: process.env.VERCEL_ENV ?? env.NODE_ENV,
      // 10% of requests traced: enough to spot slow routes, cheap on the free plan.
      tracesSampleRate: 0.1,
    });
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      enabled: Boolean(process.env.SENTRY_DSN),
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: 0.1,
    });
  }
}

/** Errors thrown while rendering or in route handlers / server actions, with request context. */
export const onRequestError = Sentry.captureRequestError;
