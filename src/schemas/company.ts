import { z } from "zod";
import { paginationParams } from "@/schemas/application";

const companyFields = z.object({
  name: z.string().trim().min(1, "Enter the company name.").max(120, "Use at most 120 characters."),
  website: z
    .url({ protocol: /^https?$/, error: "Enter a valid URL starting with http:// or https://." })
    .max(2048, "URL is too long.")
    .nullable(),
  location: z.string().trim().max(120, "Use at most 120 characters.").nullable(),
  notes: z.string().trim().max(5_000, "Use at most 5,000 characters.").nullable(),
});

const { shape } = companyFields;

export const companyInputSchema = companyFields
  .extend({
    website: shape.website.default(null),
    location: shape.location.default(null),
    notes: shape.notes.default(null),
  })
  .meta({ id: "CompanyInput" });
export type CompanyInput = z.infer<typeof companyInputSchema>;

export const companyPatchSchema = companyFields.partial().meta({ id: "CompanyPatch" });
export type CompanyPatch = z.infer<typeof companyPatchSchema>;

export const listCompaniesQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .meta({ description: "Case-insensitive search in the company name." }),
  ...paginationParams,
});
export type ListCompaniesQuery = z.infer<typeof listCompaniesQuerySchema>;
