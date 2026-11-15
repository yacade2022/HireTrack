import "server-only";
import { analysisRequested, inngest } from "@/inngest/client";
import { logger } from "@/lib/logger";
import { analyzeJobPosting, PermanentAiError } from "@/server/ai/job-analysis";
import {
  loadAnalysisJobInput,
  markAnalysisFailed,
  saveAnalysisResult,
} from "@/server/services/ai-analysis-service";

const RETRIES_EXHAUSTED = "The analysis failed after several attempts. Please try again later.";

/**
 * ai/analysis.requested → Claude → AiAnalysis row DONE or FAILED.
 *
 * Each step.run is memoized by Inngest: when a later step fails and the function is retried,
 * completed steps are replayed from their stored result instead of running again. So a failed
 * database write after a successful Claude call does not pay for a second Claude call.
 */
export const analyzeApplication = inngest.createFunction(
  {
    id: "analyze-application",
    name: "Analyze a job application with AI",
    triggers: [analysisRequested],
    // Transient failures (429, 5xx, network, malformed reply) retry with exponential backoff.
    retries: 3,
    // At most 2 analyses running at once per user: one user cannot monopolise the API quota.
    concurrency: { key: "event.data.userId", limit: 2 },
    // Runs once every retry is exhausted: the row must not stay PENDING forever.
    onFailure: async ({ event, error }) => {
      const { analysisId } = event.data.event.data;
      logger.error("AI analysis failed after all retries", { analysisId, err: error });
      await markAnalysisFailed(analysisId, RETRIES_EXHAUSTED);
    },
  },
  async ({ event, step }) => {
    const { analysisId, userId } = event.data;

    const lookup = await step.run("load-input", () => loadAnalysisJobInput(userId, analysisId));
    if (lookup.status === "skip") return { skipped: lookup.reason };
    if (lookup.status === "invalid") {
      await step.run("save-failure", () => markAnalysisFailed(analysisId, lookup.message));
      return { failed: lookup.message };
    }

    // Permanent errors are returned as a value, not thrown: throwing would trigger retries
    // that cannot succeed (bad key, refusal…). Transient errors are thrown and retried.
    const outcome = await step.run("call-claude", async () => {
      try {
        return { ok: true as const, output: await analyzeJobPosting(lookup.input) };
      } catch (error) {
        if (error instanceof PermanentAiError) {
          logger.error("AI analysis permanent failure", { analysisId, err: error.cause ?? error });
          return { ok: false as const, message: error.message };
        }
        throw error;
      }
    });

    if (!outcome.ok) {
      await step.run("save-failure", () => markAnalysisFailed(analysisId, outcome.message));
      return { failed: outcome.message };
    }

    await step.run("save-result", () => saveAnalysisResult(analysisId, outcome.output));
    return { done: true, matchScore: outcome.output.matchScore };
  },
);
