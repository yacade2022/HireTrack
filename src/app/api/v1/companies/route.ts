import { companyInputSchema, listCompaniesQuerySchema } from "@/schemas/company";
import {
  dataResponse,
  pageResponse,
  parseBody,
  parseQuery,
  route,
  unwrap,
} from "@/server/api/http";
import { toCompanyDto } from "@/server/api/mappers";
import { revalidateDashboard } from "@/server/cache";
import { createCompanyForUser, listCompanies } from "@/server/services/company-service";

/** GET /api/v1/companies: paginated, optional name search. */
export const GET = route(async ({ request, userId }) => {
  const query = parseQuery(request, listCompaniesQuerySchema);
  return pageResponse(await listCompanies(userId, query), toCompanyDto);
});

/** POST /api/v1/companies */
export const POST = route(async ({ request, userId }) => {
  const input = await parseBody(request, companyInputSchema);
  const company = unwrap(await createCompanyForUser(userId, input));
  revalidateDashboard();

  return dataResponse(toCompanyDto(company), {
    status: 201,
    location: `/api/v1/companies/${company.id}`,
  });
});
