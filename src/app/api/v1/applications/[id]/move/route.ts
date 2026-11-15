import { moveApplicationBodySchema } from "@/schemas/application";
import { dataResponse, parseBody, parseId, route, unwrap } from "@/server/api/http";
import { toApplicationDetailDto } from "@/server/api/mappers";
import { revalidateDashboard } from "@/server/cache";
import {
  getApplicationDetail,
  moveApplicationForUser,
} from "@/server/services/application-service";

/**
 * POST /api/v1/applications/{id}/move: Kanban move to a column and index.
 * A dedicated action endpoint (not PATCH) because the client states an intent ("put it third
 * in Interview") and the server derives the stored position from it.
 */
export const POST = route<{ id: string }>(async ({ request, userId, params }) => {
  const id = parseId(params.id);
  const target = await parseBody(request, moveApplicationBodySchema);
  unwrap(await moveApplicationForUser(userId, { id, ...target }));
  revalidateDashboard();

  return dataResponse(toApplicationDetailDto(unwrap(await getApplicationDetail(userId, id))));
});
