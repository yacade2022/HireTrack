// Sentry 11: build-time helpers live in the /config entry, apart from the runtime SDK.
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

// Public URL of the app. On Vercel, defaults to the project's production domain.
const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const appUrl =
  process.env.NEXT_PUBLIC_APP_URL || (vercelDomain ? `https://${vercelDomain}` : undefined);

const nextConfig: NextConfig = {
  ...(appUrl ? { env: { NEXT_PUBLIC_APP_URL: appUrl } } : {}),
  // Self-contained server bundle for the Docker image (copies only the files actually needed).
  output: "standalone",
  // Pin the project root so file tracing never picks up a lockfile from a parent directory.
  outputFileTracingRoot: __dirname,
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    // shadcn/ui imports primitives from the "radix-ui" barrel; without this, webpack cannot
    // tree-shake its namespace re-exports and ships every Radix component (~60 kB gzipped).
    optimizePackageImports: ["radix-ui"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        // The Content-Security-Policy needs a per-request nonce: it is set by src/middleware.ts.
        headers: [
          // HTTPS only, for two years, subdomains included. Ignored by browsers over plain HTTP
          // (local development), so it is safe to send everywhere.
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Isolates the browsing context from cross-origin popups (tabnabbing, XS-Leaks).
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      {
        // JSON responses never need to load anything nor be framed.
        source: "/api/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" },
        ],
      },
    ];
  },
};

/*
 * Sentry build step: uploads source maps so production stack traces point at the original
 * TypeScript. Only runs when SENTRY_AUTH_TOKEN is set (Vercel), so local and CI builds need
 * no Sentry account. `tunnelRoute` proxies browser events through our own domain, so ad
 * blockers do not silently drop error reports.
 */
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,
  tunnelRoute: "/monitoring",
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
