import { z } from "zod";
import { APPLICATION_STATUSES, CURRENCIES, REMOTE_TYPES } from "@/lib/application-meta";

// ─── Building blocks ──────────────────────────────────────────────────────────

export const idSchema = z.cuid("Invalid id.");
export const applicationStatusSchema = z.enum(APPLICATION_STATUSES);
export const remoteTypeSchema = z.enum(REMOTE_TYPES);
export const currencySchema = z.enum(CURRENCIES);

const MAX_SALARY = 10_000_000;
const salarySchema = z
  .number("Enter a number.")
  .int("Use a whole number.")
  .min(0, "Salary cannot be negative.")
  .max(MAX_SALARY, "That salary looks too high.")
  .nullable();

const httpUrlSchema = z.url({
  protocol: /^https?$/,
  error: "Enter a valid URL starting with http:// or https://.",
});

// ─── Domain input (what services accept; also the REST API body in Phase 4) ───

const applicationFields = z.object({
  jobTitle: z
    .string()
    .trim()
    .min(1, "Enter the job title.")
    .max(160, "Use at most 160 characters."),
  companyName: z
    .string()
    .trim()
    .min(1, "Enter the company name.")
    .max(120, "Use at most 120 characters."),
  status: applicationStatusSchema,
  remote: remoteTypeSchema,
  location: z.string().trim().max(120, "Use at most 120 characters.").nullable(),
  jobUrl: httpUrlSchema.max(2048, "URL is too long.").nullable(),
  jobDescription: z.string().trim().max(20_000, "Use at most 20,000 characters.").nullable(),
  salaryMin: salarySchema,
  salaryMax: salarySchema,
  currency: currencySchema,
  /** Calendar date, "YYYY-MM-DD". */
  appliedAt: z.iso.date("Enter a valid date.").nullable(),
});

type SalaryRange = { salaryMin?: number | null; salaryMax?: number | null };

function checkSalaryRange(value: SalaryRange, ctx: z.RefinementCtx): void {
  if (value.salaryMin != null && value.salaryMax != null && value.salaryMin > value.salaryMax) {
    ctx.addIssue({
      code: "custom",
      path: ["salaryMax"],
      message: "Maximum must be greater than or equal to minimum.",
    });
  }
}

/** Every field required (the UI form always sends them all). */
const applicationStrictSchema = applicationFields.superRefine(checkSalaryRange);

const { shape } = applicationFields;

/**
 * Create: only jobTitle and companyName are required, everything else has a default.
 * The defaults live here and not in applicationFields because Zod applies defaults even
 * inside .partial(): on a PATCH, every field the client left out would be reset.
 */
export const applicationInputSchema = applicationFields
  .extend({
    status: shape.status.default("WISHLIST"),
    remote: shape.remote.default("ONSITE"),
    currency: shape.currency.default("EUR"),
    location: shape.location.default(null),
    jobUrl: shape.jobUrl.default(null),
    jobDescription: shape.jobDescription.default(null),
    salaryMin: shape.salaryMin.default(null),
    salaryMax: shape.salaryMax.default(null),
    appliedAt: shape.appliedAt.default(null),
  })
  .superRefine(checkSalaryRange)
  .meta({ id: "ApplicationInput" });
export type ApplicationInput = z.infer<typeof applicationInputSchema>;

/** Partial update (PATCH): every field optional, same rules, no defaults. */
export const applicationPatchSchema = applicationFields
  .partial()
  .superRefine(checkSalaryRange)
  .meta({ id: "ApplicationPatch" });
export type ApplicationPatch = z.infer<typeof applicationPatchSchema>;

// ─── Form (what the browser sends: strings from <input>s) ─────────────────────

const blankToNull = (value: string): string | null => {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
};

/**
 * Digits in groups of three, separated the way people type salaries: "60,000", "60 000",
 * "60.000" (German/Italian), "60'000" (Swiss). French locales use non-breaking spaces.
 */
const GROUPED_THOUSANDS = /^\d{1,3}(?:[\s.,'_]\d{3})+$/;

const blankToNullNumber = (value: string): number | null => {
  const trimmed = value.replace(/[  ]/g, " ").trim();
  if (trimmed === "") return null;
  // Separators are only stripped when they really are thousands separators. Otherwise
  // "50.000" would read as 50 and "50,5" as 505: the input is left as is, and anything that
  // is not a plain number becomes NaN, which the schema reports as "Enter a number.".
  return Number(GROUPED_THOUSANDS.test(trimmed) ? trimmed.replace(/[\s.,'_]/g, "") : trimmed);
};

/**
 * Form values are always strings; this schema converts them into the domain shape and then
 * validates with the same rules as the API (single source of truth via .pipe()).
 */
export const applicationFormSchema = z
  .object({
    jobTitle: z.string(),
    companyName: z.string(),
    status: applicationStatusSchema,
    remote: remoteTypeSchema,
    location: z.string(),
    jobUrl: z.string(),
    jobDescription: z.string(),
    salaryMin: z.string(),
    salaryMax: z.string(),
    currency: currencySchema,
    appliedAt: z.string(),
  })
  .transform((form) => ({
    ...form,
    location: blankToNull(form.location),
    jobUrl: blankToNull(form.jobUrl),
    jobDescription: blankToNull(form.jobDescription),
    salaryMin: blankToNullNumber(form.salaryMin),
    salaryMax: blankToNullNumber(form.salaryMax),
    appliedAt: blankToNull(form.appliedAt),
  }))
  .pipe(applicationStrictSchema);

export type ApplicationFormValues = z.input<typeof applicationFormSchema>;

// ─── Kanban move ──────────────────────────────────────────────────────────────

const moveTarget = {
  toStatus: applicationStatusSchema,
  /** Index in the target column, counted without the moved card. */
  toIndex: z.number().int().min(0).max(10_000),
};

export const moveApplicationSchema = z.object({ id: idSchema, ...moveTarget });
export type MoveApplicationInput = z.infer<typeof moveApplicationSchema>;

/** REST body of POST /applications/{id}/move (the id comes from the path). */
export const moveApplicationBodySchema = z.object(moveTarget).meta({ id: "MoveApplicationInput" });

// ─── List query (URL search params for the list view, and GET /api/v1/applications) ───

export const APPLICATION_SORTS = [
  "updated-desc",
  "created-desc",
  "created-asc",
  "applied-desc",
  "applied-asc",
  "title-asc",
  "company-asc",
  "salary-desc",
] as const;
export type ApplicationSort = (typeof APPLICATION_SORTS)[number];

/**
 * GET forms submit empty inputs as "" (e.g. ?status=&q=). Dropping them before parsing lets
 * the schemas below stay plain (.optional() / .default()), which also documents cleanly.
 */
export function dropEmptyParams(
  params: Record<string, string | undefined>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
}

const pageParam = z.coerce.number().int().min(1).max(10_000).default(1);
const pageSizeParam = z.coerce.number().int().min(1).max(100).default(20);
export const paginationParams = { page: pageParam, pageSize: pageSizeParam };

export const listApplicationsQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional().meta({
      description: "Case-insensitive search in job title, company name and location.",
    }),
    status: applicationStatusSchema.optional(),
    remote: remoteTypeSchema.optional(),
    from: z.iso.date().optional().meta({ description: "Applied on or after (YYYY-MM-DD)." }),
    to: z.iso.date().optional().meta({ description: "Applied on or before (YYYY-MM-DD)." }),
    sort: z.enum(APPLICATION_SORTS).default("updated-desc"),
    ...paginationParams,
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: "The start date must be before the end date.",
    path: ["to"],
  });
export type ListApplicationsQuery = z.infer<typeof listApplicationsQuerySchema>;

// ─── Notes ────────────────────────────────────────────────────────────────────

const noteContentSchema = z
  .string()
  .trim()
  .min(1, "Write something first.")
  .max(5_000, "Use at most 5,000 characters.");

export const createNoteSchema = z.object({ applicationId: idSchema, content: noteContentSchema });
export type CreateNoteInput = z.infer<typeof createNoteSchema>;

/** REST body of POST /applications/{id}/notes. */
export const noteBodySchema = z.object({ content: noteContentSchema }).meta({ id: "NoteInput" });
