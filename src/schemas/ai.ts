import { z } from "zod";
import { idSchema } from "@/schemas/application";

// ─── Profile ──────────────────────────────────────────────────────────────────

export const RESUME_MAX_LENGTH = 20_000;

/**
 * Resume pasted as plain text. An empty field clears it (stored as null).
 * Idempotent on purpose: the form submits the parsed output (null for an empty field) and the
 * server action parses it again, so null must be a valid input too.
 */
export const resumeInputSchema = z.object({
  resumeText: z
    .string()
    .trim()
    .max(RESUME_MAX_LENGTH, `Use at most ${RESUME_MAX_LENGTH.toLocaleString("en-US")} characters.`)
    .nullable()
    .transform((value) => (value === null || value === "" ? null : value)),
});
export type ResumeInput = z.output<typeof resumeInputSchema>;
export type ResumeFormValues = z.input<typeof resumeInputSchema>;

// ─── Analysis request ─────────────────────────────────────────────────────────

export const requestAnalysisSchema = z.object({ applicationId: idSchema });

// ─── Model output ─────────────────────────────────────────────────────────────

/**
 * The contract between Claude and the database. It is sent to the API as a JSON Schema
 * (structured outputs: the model is constrained to produce this shape), and the same Zod
 * schema validates the reply again before anything is stored. Constraints JSON Schema cannot
 * enforce (bounds, lengths) are therefore still checked here.
 */
export const analysisSkillSchema = z.object({
  name: z.string().min(1).max(80).describe("Skill, tool or technology, e.g. 'TypeScript'."),
  required: z
    .boolean()
    .describe("true if the posting presents it as required, false if it is a nice-to-have."),
  inResume: z.boolean().describe("true if the resume gives evidence of this skill."),
});
export type AnalysisSkill = z.infer<typeof analysisSkillSchema>;

const insightList = z.array(z.string().min(1).max(400)).max(8);

export const analysisOutputSchema = z.object({
  skills: z
    .array(analysisSkillSchema)
    .max(30)
    .describe("Skills the job posting asks for, most important first."),
  matchScore: z
    .number()
    .int()
    .min(0)
    .max(100)
    .describe("How well the resume matches the posting, from 0 (no fit) to 100 (ideal fit)."),
  strengths: insightList.describe("Concrete reasons the candidate fits, citing the resume."),
  gaps: insightList.describe("Requirements the resume does not cover, with a short tip each."),
  coverLetter: z
    .string()
    .min(1)
    .max(6_000)
    .describe("Tailored cover letter, plain text, 200-350 words, paragraphs separated by \\n\\n."),
});
export type AnalysisOutput = z.infer<typeof analysisOutputSchema>;

/** JSON columns read back from the database: never trusted blindly, re-parsed on the way out. */
export const storedSkillsSchema = z.array(analysisSkillSchema);
export const storedInsightsSchema = z.array(z.string());
