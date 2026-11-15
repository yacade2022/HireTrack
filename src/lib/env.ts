import "server-only";
import { z } from "zod";

/**
 * Server environment, validated once when the server boots (see src/instrumentation.ts).
 * A missing or malformed variable crashes startup with a readable message instead of
 * surfacing later as an obscure runtime error in the middle of a request.
 *
 * Feature keys (AI, emails, background jobs, rate limiting, error tracking) are optional
 * until the phase that introduces them; the feature then checks for them explicitly.
 */
const optionalString = z.string().min(1).optional();

const serverSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // Database
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // Max connections per server instance (node-postgres default: 10). Keep it small on serverless.
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).optional(),

  // Auth.js
  AUTH_SECRET: z
    .string()
    .min(32, "AUTH_SECRET must be at least 32 characters (openssl rand -base64 32)"),
  AUTH_URL: z.url().optional(),
  AUTH_GITHUB_ID: optionalString,
  AUTH_GITHUB_SECRET: optionalString,
  // "Try the demo" one-click sign-in as the seeded demo user.
  DEMO_ENABLED: z.stringbool().default(true),

  // Claude API
  ANTHROPIC_API_KEY: optionalString,

  // Inngest
  INNGEST_EVENT_KEY: optionalString,
  INNGEST_SIGNING_KEY: optionalString,
  // "1"/"true" or a Dev Server URL forces dev mode (read by the Inngest SDK itself as well).
  INNGEST_DEV: optionalString,

  // Resend
  RESEND_API_KEY: optionalString,
  EMAIL_FROM: optionalString,

  // Upstash Redis
  UPSTASH_REDIS_REST_URL: z.url().optional(),
  UPSTASH_REDIS_REST_TOKEN: optionalString,

  // Sentry
  SENTRY_DSN: z.url().optional(),

  // Set by Vercel: "production" only on the production deployment.
  VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
});

/**
 * Settings that are fine on a laptop but dangerous on a public deployment. Checked when the
 * app runs in production mode, so a copy-pasted .env.example cannot go live.
 */
export const serverEnvSchema = serverSchema.superRefine((value, ctx) => {
  if (value.NODE_ENV !== "production") return;
  if (/replace-me/i.test(value.AUTH_SECRET)) {
    ctx.addIssue({
      code: "custom",
      path: ["AUTH_SECRET"],
      message:
        "AUTH_SECRET is still the .env.example placeholder: anyone could forge sessions. " +
        "Generate one with: openssl rand -base64 32",
    });
  }
  // Dev mode turns off the Inngest request signature check: anyone could trigger jobs.
  if (value.VERCEL_ENV === "production" && value.INNGEST_DEV) {
    ctx.addIssue({
      code: "custom",
      path: ["INNGEST_DEV"],
      message: "INNGEST_DEV must not be set in production (it disables signature checks).",
    });
  }
});

export type ServerEnv = z.infer<typeof serverSchema>;

function parseServerEnv(): ServerEnv {
  // Escape hatch for `docker build`, where runtime secrets are deliberately not present.
  if (process.env.SKIP_ENV_VALIDATION === "1") {
    return process.env as unknown as ServerEnv;
  }

  // Treat empty strings ("FOO=" in .env) as unset so optional() behaves as expected.
  const raw = Object.fromEntries(
    Object.entries(process.env).filter(([, value]) => value !== undefined && value !== ""),
  );

  const result = serverEnvSchema.safeParse(raw);
  if (!result.success) {
    console.error(`❌ Invalid environment variables:\n${z.prettifyError(result.error)}`);
    throw new Error("Invalid environment variables, see the log above.");
  }
  return result.data;
}

export const env = parseServerEnv();
