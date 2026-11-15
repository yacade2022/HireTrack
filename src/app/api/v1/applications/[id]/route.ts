import { applicationPatchSchema } from "@/schemas/application";
import { dataResponse, noContent, parseBody, parseId, route, unwrap } from "@/server/api/http";
import { toApplicationDetailDto } from "@/server/api/mappers";
import { revalidateDashboard } from "@/server/cache";
import {
  deleteApplicationForUser,
  getApplicationDetail,
  updateApplicationForUser,
} from "@/server/services/application-service";

type Params = { id: string };

/** GET /api/v1/applications/{id}: one application with its notes and status history. */
export const GET = route<Params>(async ({ userId, params }) => {
  const application = unwrap(await getApplicationDetail(userId, parseId(params.id)));
  return dataResponse(toApplicationDetailDto(application));
});

/** PATCH /api/v1/applications/{id}: partial update. A status change is recorded in the history. */
export const PATCH = route<Params>(async ({ request, userId, params }) => {
  const id = parseId(params.id);
  const patch = await parseBody(request, applicationPatchSchema);
  unwrap(await updateApplicationForUser(userId, id, patch));
  revalidateDashboard();

  return dataResponse(toApplicationDetailDto(unwrap(await getApplicationDetail(userId, id))));
});

/** DELETE /api/v1/applications/{id} */
export const DELETE = route<Params>(async ({ userId, params }) => {
  unwrap(await deleteApplicationForUser(userId, parseId(params.id)));
  revalidateDashboard();
  return noContent();
});
