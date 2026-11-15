"use server";

import { ok, validationFailure, type Result } from "@/lib/result";
import { requestAnalysisSchema } from "@/schemas/ai";
import { withUser } from "@/server/actions/action-utils";
import { revalidateDashboard } from "@/server/cache";
import { requestAnalysis } from "@/server/services/ai-analysis-service";

export async function requestAnalysisAction(input: unknown): Promise<Result> {
  return withUser(async (userId) => {
    const parsed = requestAnalysisSchema.safeParse(input);
    if (!parsed.success) return validationFailure(parsed.error);

    const result = await requestAnalysis(userId, parsed.data.applicationId);
    if (!result.ok) return result;
    revalidateDashboard();
    return ok();
  });
}
