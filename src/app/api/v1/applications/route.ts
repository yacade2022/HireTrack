import { applicationInputSchema, listApplicationsQuerySchema } from "@/schemas/application";
import {
  dataResponse,
  pageResponse,
  parseBody,
  parseQuery,
  route,
  unwrap,
} from "@/server/api/http";
import { toApplicationDetailDto, toApplicationDto } from "@/server/api/mappers";
import { revalidateDashboard } from "@/server/cache";
import {
  createApplicationForUser,
  getApplicationDetail,
  listApplications,
} from "@/server/services/application-service";

/** GET /api/v1/applications: paginated list with search, filters and sorting. */
export const GET = route(async ({ request, userId }) => {
  const query = parseQuery(request, listApplicationsQuerySchema);
  return pageResponse(await listApplications(userId, query), toApplicationDto);
});

/** POST /api/v1/applications: create (the company is created on the fly if its name is new). */
export const POST = route(async ({ request, userId }) => {
  const input = await parseBody(request, applicationInputSchema);
  const { id } = unwrap(await createApplicationForUser(userId, input));
  revalidateDashboard();

  const created = unwrap(await getApplicationDetail(userId, id));
  return dataResponse(toApplicationDetailDto(created), {
    status: 201,
    location: `/api/v1/applications/${id}`,
  });
});
