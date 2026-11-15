import "server-only";
import type { AnalysisStatus } from "@/generated/prisma/client";
import type { AnalysisOutput } from "@/schemas/ai";
import type { DbClient } from "./db-client";

const analysisSelect = {
  id: true,
  status: true,
  skills: true,
  matchScore: true,
  strengths: true,
  gaps: true,
  coverLetter: true,
  errorMessage: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Raw row: the JSON columns are still `unknown`-ish and get parsed by the service. */
export type AnalysisRow = {
  id: string;
  status: AnalysisStatus;
  skills: unknown;
  matchScore: number | null;
  strengths: unknown;
  gaps: unknown;
  coverLetter: string | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** Everything the background job needs to build the prompt. */
export type AnalysisJobInput = {
  id: string;
  status: AnalysisStatus;
  application: {
    jobTitle: string;
    jobDescription: string | null;
    company: { name: string };
    user: { name: string | null; resumeText: string | null };
  };
};

/** Ownership and prerequisites of a new analysis, in one query. */
export function findAnalysisPrerequisites(
  client: DbClient,
  userId: string,
  applicationId: string,
): Promise<{ jobDescription: string | null; user: { resumeText: string | null } } | null> {
  return client.application.findFirst({
    where: { id: applicationId, userId },
    select: { jobDescription: true, user: { select: { resumeText: true } } },
  });
}

/** Caller must have verified that the application belongs to the user. */
export function createPendingAnalysis(
  client: DbClient,
  applicationId: string,
): Promise<{ id: string }> {
  return client.aiAnalysis.create({ data: { applicationId }, select: { id: true } });
}

/** AiAnalysis has no userId: ownership goes through the parent application, in the same query. */
export function findLatestAnalysis(
  client: DbClient,
  userId: string,
  applicationId: string,
): Promise<AnalysisRow | null> {
  return client.aiAnalysis.findFirst({
    where: { applicationId, application: { userId } },
    orderBy: { createdAt: "desc" },
    select: analysisSelect,
  });
}

/** A PENDING analysis started after `since`, i.e. one that may still be running. */
export function findRunningAnalysis(
  client: DbClient,
  applicationId: string,
  since: Date,
): Promise<{ id: string } | null> {
  return client.aiAnalysis.findFirst({
    where: { applicationId, status: "PENDING", createdAt: { gte: since } },
    select: { id: true },
  });
}

/**
 * Scoped by userId even though the id comes from our own event: the job never trusts its
 * payload more than an API route trusts a request body.
 */
export function findAnalysisJobInput(
  client: DbClient,
  userId: string,
  analysisId: string,
): Promise<AnalysisJobInput | null> {
  return client.aiAnalysis.findFirst({
    where: { id: analysisId, application: { userId } },
    select: {
      id: true,
      status: true,
      application: {
        select: {
          jobTitle: true,
          jobDescription: true,
          company: { select: { name: true } },
          user: { select: { name: true, resumeText: true } },
        },
      },
    },
  });
}

/**
 * Only a PENDING row can be completed or failed: a retried step or a late failure handler
 * can never overwrite a final result. Returns whether the row was updated.
 */
export async function completeAnalysis(
  client: DbClient,
  analysisId: string,
  output: AnalysisOutput,
): Promise<boolean> {
  const { count } = await client.aiAnalysis.updateMany({
    where: { id: analysisId, status: "PENDING" },
    data: {
      status: "DONE",
      skills: output.skills,
      matchScore: output.matchScore,
      strengths: output.strengths,
      gaps: output.gaps,
      coverLetter: output.coverLetter,
      errorMessage: null,
    },
  });
  return count === 1;
}

export async function failAnalysis(
  client: DbClient,
  analysisId: string,
  errorMessage: string,
): Promise<boolean> {
  const { count } = await client.aiAnalysis.updateMany({
    where: { id: analysisId, status: "PENDING" },
    data: { status: "FAILED", errorMessage },
  });
  return count === 1;
}
