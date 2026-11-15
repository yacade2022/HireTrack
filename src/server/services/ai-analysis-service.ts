import "server-only";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { fail, ok, type Result } from "@/lib/result";
import {
  storedInsightsSchema,
  storedSkillsSchema,
  type AnalysisOutput,
  type AnalysisSkill,
} from "@/schemas/ai";
import { analysisRequested, inngest } from "@/inngest/client";
import { AI_NOT_CONFIGURED, isAiConfigured, type JobAnalysisInput } from "@/server/ai/job-analysis";
import { consumeAiQuota, AI_DAILY_LIMIT } from "@/server/rate-limit";
import {
  completeAnalysis,
  createPendingAnalysis,
  failAnalysis,
  findAnalysisJobInput,
  findAnalysisPrerequisites,
  findLatestAnalysis,
  findRunningAnalysis,
  type AnalysisRow,
} from "@/server/repositories/ai-analysis-repository";
import { findOwnedApplication } from "@/server/repositories/application-repository";

/**
 * A PENDING row older than this is considered lost (job crashed, Inngest unreachable): it is
 * shown as failed and no longer blocks a new request. Comfortably above the job's worst case.
 */
const RUNNING_TIMEOUT_MS = 15 * 60 * 1000;

const NOT_FOUND = "Application not found.";

// ─── View model ───────────────────────────────────────────────────────────────

export type AnalysisView =
  | { status: "PENDING"; id: string; createdAt: Date }
  | { status: "FAILED"; id: string; createdAt: Date; errorMessage: string }
  | {
      status: "DONE";
      id: string;
      createdAt: Date;
      completedAt: Date;
      skills: AnalysisSkill[];
      matchScore: number;
      strengths: string[];
      gaps: string[];
      coverLetter: string;
    };

const FAILED_DEFAULT = "The analysis failed. Please try again.";

/** JSON columns are re-validated on read: a malformed row degrades to FAILED, never crashes. */
export function toAnalysisView(row: AnalysisRow, now = new Date()): AnalysisView {
  const base = { id: row.id, createdAt: row.createdAt };

  if (row.status === "PENDING") {
    return now.getTime() - row.createdAt.getTime() > RUNNING_TIMEOUT_MS
      ? { ...base, status: "FAILED", errorMessage: "The analysis timed out. Please try again." }
      : { ...base, status: "PENDING" };
  }

  if (row.status === "FAILED") {
    return { ...base, status: "FAILED", errorMessage: row.errorMessage ?? FAILED_DEFAULT };
  }

  const skills = storedSkillsSchema.safeParse(row.skills);
  const strengths = storedInsightsSchema.safeParse(row.strengths);
  const gaps = storedInsightsSchema.safeParse(row.gaps);
  if (
    !skills.success ||
    !strengths.success ||
    !gaps.success ||
    row.matchScore === null ||
    row.coverLetter === null
  ) {
    return { ...base, status: "FAILED", errorMessage: FAILED_DEFAULT };
  }
  return {
    ...base,
    status: "DONE",
    completedAt: row.updatedAt,
    skills: skills.data,
    matchScore: row.matchScore,
    strengths: strengths.data,
    gaps: gaps.data,
    coverLetter: row.coverLetter,
  };
}

function formatRetryDelay(resetAt: Date): string {
  const minutes = Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 60_000));
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.ceil(minutes / 60);
  return `${hours} hour${hours === 1 ? "" : "s"}`;
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export async function getLatestAnalysis(
  userId: string,
  applicationId: string,
): Promise<Result<AnalysisView | null>> {
  const application = await findOwnedApplication(db, userId, applicationId);
  if (!application) return fail("NOT_FOUND", NOT_FOUND);
  const row = await findLatestAnalysis(db, userId, applicationId);
  return ok(row ? toAnalysisView(row) : null);
}

// ─── Commands ─────────────────────────────────────────────────────────────────

/**
 * Starts an analysis: checks are ordered from cheapest to most "expensive", and the quota is
 * only consumed once the request is known to be valid, so a mistake never costs a credit.
 * The Claude call itself happens in the background job (src/inngest/functions): an HTTP
 * request waiting a minute on an LLM would hit serverless timeouts and could not be retried.
 */
export async function requestAnalysis(
  userId: string,
  applicationId: string,
): Promise<Result<AnalysisView>> {
  if (!isAiConfigured()) return fail("SERVICE_UNAVAILABLE", AI_NOT_CONFIGURED);

  const prerequisites = await findAnalysisPrerequisites(db, userId, applicationId);
  if (!prerequisites) return fail("NOT_FOUND", NOT_FOUND);
  if (!prerequisites.jobDescription) {
    return fail(
      "VALIDATION_ERROR",
      "Add the job description to this application first (Edit → Job description).",
    );
  }
  if (!prerequisites.user.resumeText) {
    return fail("VALIDATION_ERROR", "Add your resume on the Profile page first.");
  }

  const running = await findRunningAnalysis(
    db,
    applicationId,
    new Date(Date.now() - RUNNING_TIMEOUT_MS),
  );
  if (running) return fail("CONFLICT", "An analysis is already running for this application.");

  const quota = await consumeAiQuota(userId);
  if (quota.status === "limited") {
    return fail(
      "RATE_LIMITED",
      `You have used your ${AI_DAILY_LIMIT} AI analyses for the last 24 hours. ` +
        `Try again in ${formatRetryDelay(quota.resetAt)}.`,
    );
  }
  if (quota.status === "unavailable") {
    return fail("SERVICE_UNAVAILABLE", "AI analysis is temporarily unavailable. Please try again.");
  }

  const analysis = await createPendingAnalysis(db, applicationId);
  try {
    await inngest.send(analysisRequested.create({ analysisId: analysis.id, userId }));
  } catch (error) {
    // Without the event nothing would ever process the row: close it now rather than leave
    // a spinner that only stops at the timeout.
    logger.error("Could not enqueue the AI analysis", { analysisId: analysis.id, err: error });
    await failAnalysis(db, analysis.id, "The analysis could not be started. Please try again.");
    return fail("SERVICE_UNAVAILABLE", "The analysis could not be started. Please try again.");
  }

  return ok({ status: "PENDING", id: analysis.id, createdAt: new Date() });
}

// ─── Background job helpers (called by the Inngest function) ─────────────────

export type JobInputLookup =
  | { status: "ready"; input: JobAnalysisInput }
  | { status: "skip"; reason: string }
  | { status: "invalid"; message: string };

export async function loadAnalysisJobInput(
  userId: string,
  analysisId: string,
): Promise<JobInputLookup> {
  const row = await findAnalysisJobInput(db, userId, analysisId);
  // Deleted with its application, or already finished (duplicate event delivery).
  if (!row) return { status: "skip", reason: "analysis not found" };
  if (row.status !== "PENDING") return { status: "skip", reason: `analysis is ${row.status}` };

  // The description or resume may have been removed between the request and the job.
  const { jobDescription, jobTitle, company, user } = row.application;
  if (!jobDescription) return { status: "invalid", message: "The job description is empty." };
  if (!user.resumeText) return { status: "invalid", message: "Your resume is empty." };

  return {
    status: "ready",
    input: { jobTitle, companyName: company.name, jobDescription, resumeText: user.resumeText },
  };
}

export function saveAnalysisResult(analysisId: string, output: AnalysisOutput): Promise<boolean> {
  return completeAnalysis(db, analysisId, output);
}

export function markAnalysisFailed(analysisId: string, message: string): Promise<boolean> {
  return failAnalysis(db, analysisId, message);
}
