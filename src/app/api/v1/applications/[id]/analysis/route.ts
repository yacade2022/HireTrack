import { dataResponse, parseId, route, unwrap } from "@/server/api/http";
import { toAnalysisDto } from "@/server/api/mappers";
import { revalidateDashboard } from "@/server/cache";
import { getLatestAnalysis, requestAnalysis } from "@/server/services/ai-analysis-service";

type Params = { id: string };

/** GET /api/v1/applications/{id}/analysis: the latest analysis, or `data: null` if none yet. */
export const GET = route<Params>(async ({ userId, params }) => {
  const analysis = unwrap(await getLatestAnalysis(userId, parseId(params.id)));
  return dataResponse(analysis ? toAnalysisDto(analysis) : null);
});

/**
 * POST /api/v1/applications/{id}/analysis: starts an analysis in the background.
 * 202 Accepted: the work is queued, not done; clients poll GET until the status is final.
 */
export const POST = route<Params>(async ({ userId, params }) => {
  const applicationId = parseId(params.id);
  const analysis = unwrap(await requestAnalysis(userId, applicationId));
  revalidateDashboard();

  return dataResponse(toAnalysisDto(analysis), {
    status: 202,
    location: `/api/v1/applications/${applicationId}/analysis`,
  });
});
