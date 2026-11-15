import { z } from "zod";

/**
 * Public (browser-exposed) environment. Next.js inlines NEXT_PUBLIC_* at build time only
 * when they are referenced literally, so each one is read by name below.
 */
const clientSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  // Browser error reporting (read directly by src/lib/report-error.ts, validated here at
  // boot). A DSN is not a secret: it only allows sending events.
  NEXT_PUBLIC_SENTRY_DSN: z.url().optional(),
});

export const clientEnv = clientSchema.parse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN || undefined,
});
