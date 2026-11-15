"use server";

import { validationFailure, type Result } from "@/lib/result";
import { resumeInputSchema } from "@/schemas/ai";
import { withUser } from "@/server/actions/action-utils";
import { revalidateDashboard } from "@/server/cache";
import { saveResume } from "@/server/services/profile-service";

export async function saveResumeAction(input: unknown): Promise<Result> {
  return withUser(async (userId) => {
    const parsed = resumeInputSchema.safeParse(input);
    if (!parsed.success) return validationFailure(parsed.error);

    const result = await saveResume(userId, parsed.data);
    // Application pages show whether the analysis can run, which depends on the resume.
    if (result.ok) revalidateDashboard();
    return result;
  });
}
