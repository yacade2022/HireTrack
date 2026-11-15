import "server-only";
import { toDateInputValue } from "@/lib/format";
import type { ApplicationStats } from "@/lib/stats";
import type {
  AnalysisDto,
  ApplicationDetailDto,
  ApplicationDto,
  CompanyDto,
  NoteDto,
  StatsDto,
} from "@/schemas/api";
import type {
  ApplicationDetail,
  ApplicationSummary,
} from "@/server/repositories/application-repository";
import type { CompanyRecord } from "@/server/repositories/company-repository";
import type { NoteRecord } from "@/server/repositories/note-repository";
import type { AnalysisView } from "@/server/services/ai-analysis-service";

/*
 * Database records → API DTOs. Return types come from the Zod response schemas, so adding a
 * field to the contract without mapping it (or the reverse) does not compile.
 */

export function toApplicationDto(application: ApplicationSummary): ApplicationDto {
  return {
    id: application.id,
    jobTitle: application.jobTitle,
    company: application.company,
    status: application.status,
    remote: application.remote,
    location: application.location,
    salaryMin: application.salaryMin,
    salaryMax: application.salaryMax,
    currency: application.currency,
    appliedAt: application.appliedAt ? toDateInputValue(application.appliedAt) : null,
    position: application.position,
    createdAt: application.createdAt.toISOString(),
    updatedAt: application.updatedAt.toISOString(),
  };
}

export function toNoteDto(note: NoteRecord): NoteDto {
  return { id: note.id, content: note.content, createdAt: note.createdAt.toISOString() };
}

export function toApplicationDetailDto(application: ApplicationDetail): ApplicationDetailDto {
  return {
    ...toApplicationDto(application),
    jobUrl: application.jobUrl,
    jobDescription: application.jobDescription,
    notes: application.notes.map(toNoteDto),
    statusHistory: application.statusHistory.map((change) => ({
      id: change.id,
      fromStatus: change.fromStatus,
      toStatus: change.toStatus,
      changedAt: change.changedAt.toISOString(),
    })),
  };
}

export function toCompanyDto(company: CompanyRecord): CompanyDto {
  return {
    id: company.id,
    name: company.name,
    website: company.website,
    location: company.location,
    notes: company.notes,
    applicationCount: company._count.applications,
    createdAt: company.createdAt.toISOString(),
    updatedAt: company.updatedAt.toISOString(),
  };
}

/** One flat shape for every status (nulls until DONE): easier for clients than a union. */
export function toAnalysisDto(analysis: AnalysisView): AnalysisDto {
  const empty = {
    completedAt: null,
    matchScore: null,
    skills: null,
    strengths: null,
    gaps: null,
    coverLetter: null,
    errorMessage: null,
  };
  const base = { id: analysis.id, createdAt: analysis.createdAt.toISOString() };

  switch (analysis.status) {
    case "PENDING":
      return { ...base, ...empty, status: "PENDING" };
    case "FAILED":
      return { ...base, ...empty, status: "FAILED", errorMessage: analysis.errorMessage };
    case "DONE":
      return {
        ...base,
        status: "DONE",
        completedAt: analysis.completedAt.toISOString(),
        matchScore: analysis.matchScore,
        skills: analysis.skills,
        strengths: analysis.strengths,
        gaps: analysis.gaps,
        coverLetter: analysis.coverLetter,
        errorMessage: null,
      };
  }
}

export function toStatsDto(stats: ApplicationStats): StatsDto {
  return {
    ...stats,
    from: stats.from ? toDateInputValue(stats.from) : null,
    to: toDateInputValue(stats.to),
    weekly: stats.weekly.map(({ weekStart, count }) => ({
      weekStart: toDateInputValue(weekStart),
      count,
    })),
  };
}
