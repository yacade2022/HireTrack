import { statsQuerySchema } from "@/schemas/stats";
import { dataResponse, parseQuery, route } from "@/server/api/http";
import { toStatsDto } from "@/server/api/mappers";
import { getApplicationStats } from "@/server/services/stats-service";

/** GET /api/v1/stats?range=30d|90d|1y|all: statistics of the current user's job search. */
export const GET = route(async ({ request, userId }) => {
  const { range } = parseQuery(request, statsQuerySchema);
  return dataResponse(toStatsDto(await getApplicationStats(userId, range)));
});
