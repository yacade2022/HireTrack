import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { paginate, type Paginated } from "@/lib/pagination";
import { fail, ok, type Result } from "@/lib/result";
import type { CompanyInput, CompanyPatch, ListCompaniesQuery } from "@/schemas/company";
import {
  createCompany,
  deleteOwnedCompany,
  findCompaniesPage,
  findCompany,
  findCompanyByName,
  findCompanyOptions,
  updateOwnedCompany,
  type CompanyOption,
  type CompanyRecord,
} from "@/server/repositories/company-repository";
import type { DbClient } from "@/server/repositories/db-client";

const NOT_FOUND = "Company not found.";
const NAME_TAKEN = "You already have a company with this name.";
const nameTaken = () => fail("CONFLICT", NAME_TAKEN, { name: [NAME_TAKEN] });

/** P2002 = unique constraint, P2003 = foreign key constraint. */
function isPrismaError(error: unknown, code: "P2002" | "P2003"): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

// ─── Used by the application flows ────────────────────────────────────────────

export function listCompanyOptions(userId: string): Promise<CompanyOption[]> {
  return findCompanyOptions(db, userId);
}

/**
 * Returns the user's company with this name (case-insensitive), creating it if needed.
 * Safe inside a transaction and under concurrency: the insert is ON CONFLICT DO NOTHING
 * (createMany + skipDuplicates), so two requests creating "Qonto" at once cannot fail or
 * abort the surrounding transaction; both then read the same row.
 */
export async function resolveCompany(
  client: DbClient,
  userId: string,
  name: string,
): Promise<CompanyOption> {
  const existing = await findCompanyByName(client, userId, name);
  if (existing) return existing;

  await client.company.createMany({ data: [{ userId, name }], skipDuplicates: true });

  const created = await findCompanyByName(client, userId, name);
  if (!created) throw new Error("Company could not be created.");
  return created;
}

// ─── Company CRUD (REST API) ──────────────────────────────────────────────────

export async function listCompanies(
  userId: string,
  query: ListCompaniesQuery,
): Promise<Paginated<CompanyRecord>> {
  const { items, total } = await findCompaniesPage(db, userId, query);
  return paginate(items, total, query.page, query.pageSize);
}

export async function getCompany(userId: string, id: string): Promise<Result<CompanyRecord>> {
  const company = await findCompany(db, userId, id);
  return company ? ok(company) : fail("NOT_FOUND", NOT_FOUND);
}

export async function createCompanyForUser(
  userId: string,
  input: CompanyInput,
): Promise<Result<CompanyRecord>> {
  if (await findCompanyByName(db, userId, input.name)) return nameTaken();
  try {
    return ok(await createCompany(db, userId, input));
  } catch (error) {
    if (isPrismaError(error, "P2002")) return nameTaken(); // lost a race with another request
    throw error;
  }
}

export async function updateCompanyForUser(
  userId: string,
  id: string,
  patch: CompanyPatch,
): Promise<Result<CompanyRecord>> {
  if (patch.name !== undefined) {
    const sameName = await findCompanyByName(db, userId, patch.name);
    if (sameName && sameName.id !== id) return nameTaken();
  }

  try {
    const updated = await updateOwnedCompany(db, userId, id, patch);
    if (!updated) return fail("NOT_FOUND", NOT_FOUND);
  } catch (error) {
    if (isPrismaError(error, "P2002")) return nameTaken();
    throw error;
  }
  return getCompany(userId, id);
}

/**
 * A company that still has applications cannot be deleted (the foreign key is NO ACTION):
 * the client gets a 409 explaining why, instead of losing data or seeing a 500.
 */
export async function deleteCompanyForUser(userId: string, id: string): Promise<Result> {
  const company = await findCompany(db, userId, id);
  if (!company) return fail("NOT_FOUND", NOT_FOUND);

  const inUse = (count: number) =>
    fail(
      "CONFLICT",
      `This company still has ${count} application${count === 1 ? "" : "s"}. Delete or move them first.`,
    );
  if (company._count.applications > 0) return inUse(company._count.applications);

  try {
    const deleted = await deleteOwnedCompany(db, userId, id);
    return deleted ? ok() : fail("NOT_FOUND", NOT_FOUND);
  } catch (error) {
    // An application was attached between the check and the delete.
    if (isPrismaError(error, "P2003")) return inUse(1);
    throw error;
  }
}
