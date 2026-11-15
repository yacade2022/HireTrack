// Type-only: erased at build time, so it does not pull the SDK into the bundle.
import type * as SentryBrowserSdk from "@sentry/nextjs";

/**
 * Browser error reporting without putting Sentry on the critical path.
 *
 * The browser SDK is ~70 kB gzipped; imported statically it lands in the bundle of every page
 * (the landing page included) and delays hydration. Here it is only fetched after the page is
 * interactive, and only when a DSN is configured; error boundaries report through
 * `reportError`, which waits for it. Trade-off: an error thrown in the first moments, before
 * the SDK has loaded, is not reported. Server errors are unaffected (instrumentation.ts).
 *
 * NEXT_PUBLIC_* is read directly (not through env-client.ts) so Zod stays out of the bundle.
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

type SentryBrowser = typeof SentryBrowserSdk;
let sentry: Promise<SentryBrowser | null> | null = null;

export function loadSentry(): Promise<SentryBrowser | null> {
  if (!dsn || typeof window === "undefined") return Promise.resolve(null);
  sentry ??= import("@sentry/nextjs").then((Sentry) => {
    Sentry.init({ dsn, environment: process.env.NEXT_PUBLIC_VERCEL_ENV });
    return Sentry;
  });
  return sentry;
}

export function reportError(error: unknown): void {
  void loadSentry().then((Sentry) => Sentry?.captureException(error));
}
