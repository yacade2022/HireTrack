import { companyPatchSchema } from "@/schemas/company";
import { dataResponse, noContent, parseBody, parseId, route, unwrap } from "@/server/api/http";
import { toCompanyDto } from "@/server/api/mappers";
import { revalidateDashboard } from "@/server/cache";
import {
  deleteCompanyForUser,
  getCompany,
  updateCompanyForUser,
} from "@/server/services/company-service";

type Params = { id: string };

/** GET /api/v1/companies/{id} */
export const GET = route<Params>(async ({ userId, params }) => {
  return dataResponse(toCompanyDto(unwrap(await getCompany(userId, parseId(params.id)))));
});

/** PATCH /api/v1/companies/{id} */
export const PATCH = route<Params>(async ({ request, userId, params }) => {
  const id = parseId(params.id);
  const patch = await parseBody(request, companyPatchSchema);
  const company = unwrap(await updateCompanyForUser(userId, id, patch));
  revalidateDashboard();
  return dataResponse(toCompanyDto(company));
});

/** DELETE /api/v1/companies/{id}: 409 while the company still has applications. */
export const DELETE = route<Params>(async ({ userId, params }) => {
  unwrap(await deleteCompanyForUser(userId, parseId(params.id)));
  revalidateDashboard();
  return noContent();
});
