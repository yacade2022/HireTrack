import "server-only";
import { eventType, Inngest } from "inngest";
import { z } from "zod";
import { env } from "@/lib/env";
import { idSchema } from "@/schemas/application";

/**
 * Inngest runs background jobs as durable functions: each step's result is persisted, failed
 * steps are retried with backoff, and runs are visible in a dashboard. Our server only exposes
 * /api/inngest; Inngest calls it, so no worker process or queue has to be operated.
 *
 * Keys (INNGEST_EVENT_KEY, INNGEST_SIGNING_KEY) are read from the environment by the SDK.
 * In development the SDK talks to the local Dev Server (`npx inngest-cli@latest dev`);
 * INNGEST_DEV=1 forces dev mode in any environment (e.g. `next start` locally).
 */
export const inngest = new Inngest({
  id: "hiretrack",
  // Explicit INNGEST_DEV wins (the SDK reads it); otherwise dev mode follows NODE_ENV.
  isDev: env.INNGEST_DEV === undefined ? env.NODE_ENV === "development" : undefined,
});

// ─── Events ───────────────────────────────────────────────────────────────────
// The schema validates payloads at runtime and types `event.data` in the handlers.

export const analysisRequested = eventType("ai/analysis.requested", {
  schema: z.object({ analysisId: idSchema, userId: idSchema }),
});

/** One per user with due reminders, sent by the daily cron (fan-out). */
export const followUpDigestRequested = eventType("reminders/digest.requested", {
  schema: z.object({ userId: idSchema }),
});
