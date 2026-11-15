import { z } from "zod";
import { analysisSkillSchema } from "@/schemas/ai";
import { FUNNEL_STAGES, statsRangeSchema } from "@/schemas/stats";
import {
  applicationStatusSchema,
  currencySchema,
  idSchema,
  remoteTypeSchema,
} from "@/schemas/application";

/**
 * Shapes of the REST API responses (DTOs). They are the contract of /api/v1:
 * - mappers in src/server/api/mappers.ts are typed against them (z.infer), so a response
 *   that drifts from the contract is a compile error;
 * - the OpenAPI document is generated from them, so the docs cannot go stale.
 * Database models are never returned directly: DTOs decide what is public.
 */

const isoDateTime = z.iso.datetime().meta({ example: "2026-11-13T09:30:00.000Z" });
const isoDate = z.iso.date().meta({ example: "2026-11-13" });

export const companyRefSchema = z.object({ id: idSchema, name: z.string() });

export const applicationDtoSchema = z
  .object({
    id: idSchema,
    jobTitle: z.string(),
    company: companyRefSchema,
    status: applicationStatusSchema,
    remote: remoteTypeSchema,
    location: z.string().nullable(),
    salaryMin: z.number().int().nullable(),
    salaryMax: z.number().int().nullable(),
    // Plain string: rows created before a currency was dropped from the list must still serialise.
    currency: z.string().meta({ example: currencySchema.options[0] }),
    appliedAt: isoDate.nullable(),
    position: z.number().meta({ description: "Order inside the Kanban column (ascending)." }),
    createdAt: isoDateTime,
    updatedAt: isoDateTime,
  })
  .meta({ id: "Application" });
export type ApplicationDto = z.infer<typeof applicationDtoSchema>;

export const noteDtoSchema = z
  .object({ id: idSchema, content: z.string(), createdAt: isoDateTime })
  .meta({ id: "Note" });
export type NoteDto = z.infer<typeof noteDtoSchema>;

export const statusChangeDtoSchema = z
  .object({
    id: idSchema,
    fromStatus: applicationStatusSchema.nullable(),
    toStatus: applicationStatusSchema,
    changedAt: isoDateTime,
  })
  .meta({ id: "StatusChange" });

export const applicationDetailDtoSchema = applicationDtoSchema
  .extend({
    jobUrl: z.string().nullable(),
    jobDescription: z.string().nullable(),
    notes: z.array(noteDtoSchema),
    statusHistory: z.array(statusChangeDtoSchema),
  })
  .meta({ id: "ApplicationDetail" });
export type ApplicationDetailDto = z.infer<typeof applicationDetailDtoSchema>;

export const companyDtoSchema = z
  .object({
    id: idSchema,
    name: z.string(),
    website: z.string().nullable(),
    location: z.string().nullable(),
    notes: z.string().nullable(),
    applicationCount: z.number().int(),
    createdAt: isoDateTime,
    updatedAt: isoDateTime,
  })
  .meta({ id: "Company" });
export type CompanyDto = z.infer<typeof companyDtoSchema>;

export const analysisDtoSchema = z
  .object({
    id: idSchema,
    status: z.enum(["PENDING", "DONE", "FAILED"]).meta({
      description: "PENDING while the background job runs; poll until DONE or FAILED.",
    }),
    createdAt: isoDateTime,
    completedAt: isoDateTime.nullable(),
    matchScore: z.number().int().min(0).max(100).nullable(),
    skills: z.array(analysisSkillSchema).nullable(),
    strengths: z.array(z.string()).nullable(),
    gaps: z.array(z.string()).nullable(),
    coverLetter: z.string().nullable(),
    errorMessage: z.string().nullable().meta({ description: "Set when status is FAILED." }),
  })
  .meta({ id: "AiAnalysis" });
export type AnalysisDto = z.infer<typeof analysisDtoSchema>;

const rateSchema = z.number().min(0).max(1).nullable().meta({
  description: "Share of applied applications, 0 to 1. Null when nothing was applied to.",
  example: 0.42,
});

export const statsDtoSchema = z
  .object({
    range: statsRangeSchema,
    from: isoDate.nullable().meta({ description: "First day included. Null for `all`." }),
    to: isoDate,
    totals: z.object({
      tracked: z
        .number()
        .int()
        .meta({ description: "Applications in the period, wishlist included." }),
      applied: z.number().int().meta({ description: "Applications actually sent." }),
      active: z.number().int().meta({ description: "Currently APPLIED or INTERVIEW." }),
      offers: z.number().int(),
    }),
    rates: z.object({
      response: rateSchema.meta({
        description: "Reached INTERVIEW, OFFER or REJECTED (ghosting is not an answer).",
      }),
      interview: rateSchema.meta({ description: "Reached INTERVIEW or OFFER." }),
      offer: rateSchema.meta({ description: "Reached OFFER." }),
    }),
    timeToFirstResponse: z.object({
      averageDays: z.number().nullable(),
      medianDays: z.number().nullable(),
      sampleSize: z.number().int().meta({ description: "Applications that got an answer." }),
    }),
    funnel: z.array(z.object({ stage: z.enum(FUNNEL_STAGES), count: z.number().int() })),
    statusBreakdown: z.array(
      z.object({ status: applicationStatusSchema, count: z.number().int() }),
    ),
    weekly: z
      .array(z.object({ weekStart: isoDate, count: z.number().int() }))
      .meta({ description: "Applications sent per ISO week (Monday, UTC), at most 52 weeks." }),
  })
  .meta({ id: "Statistics" });
export type StatsDto = z.infer<typeof statsDtoSchema>;

export const paginationMetaSchema = z
  .object({
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  })
  .meta({ id: "PaginationMeta" });

export const errorCodeSchema = z.enum([
  "VALIDATION_ERROR",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
]);

export const errorResponseSchema = z
  .object({
    error: z.object({
      code: errorCodeSchema,
      message: z.string(),
      details: z
        .record(z.string(), z.array(z.string()))
        .optional()
        .meta({ description: "Per-field messages, present on VALIDATION_ERROR." }),
    }),
  })
  .meta({ id: "Error" });

/** Envelopes: every success body is `{ data }`, lists add `meta`. */
export const dataOf = <T extends z.ZodType>(schema: T) => z.object({ data: schema });
export const pageOf = <T extends z.ZodType>(schema: T) =>
  z.object({ data: z.array(schema), meta: paginationMetaSchema });
