import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { CompanyInput, CompanyPatch, ListCompaniesQuery } from "@/schemas/company";
import type { DbClient } from "./db-client";
import { escapeLike } from "./like-pattern";

export type CompanyOption = { id: string; name: string };

const companySelect = {
  id: true,
  name: true,
  website: true,
  location: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { applications: true } },
} satisfies Prisma.CompanySelect;

export type CompanyRecord = Prisma.CompanyGetPayload<{ select: typeof companySelect }>;

// ─── Queries (all scoped by userId) ───────────────────────────────────────────

export function findCompanyOptions(client: DbClient, userId: string): Promise<CompanyOption[]> {
  return client.company.findMany({
    where: { userId },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

/** Case-insensitive lookup, so "qonto" reuses the existing "Qonto". */
export function findCompanyByName(
  client: DbClient,
  userId: string,
  name: string,
): Promise<CompanyOption | null> {
  return client.company.findFirst({
    where: { userId, name: { equals: escapeLike(name), mode: "insensitive" } },
    select: { id: true, name: true },
  });
}

export function findCompany(
  client: DbClient,
  userId: string,
  id: string,
): Promise<CompanyRecord | null> {
  return client.company.findFirst({ where: { id, userId }, select: companySelect });
}

export async function findCompaniesPage(
  client: PrismaClient,
  userId: string,
  query: ListCompaniesQuery,
): Promise<{ items: CompanyRecord[]; total: number }> {
  const where: Prisma.CompanyWhereInput = {
    userId,
    ...(query.q ? { name: { contains: escapeLike(query.q), mode: "insensitive" } } : {}),
  };
  const [items, total] = await client.$transaction([
    client.company.findMany({
      where,
      select: companySelect,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    client.company.count({ where }),
  ]);
  return { items, total };
}

// ─── Writes ───────────────────────────────────────────────────────────────────

export function createCompany(
  client: DbClient,
  userId: string,
  data: CompanyInput,
): Promise<CompanyRecord> {
  return client.company.create({ data: { ...data, userId }, select: companySelect });
}

/** updateMany/deleteMany with userId in the filter: ownership check and write in one statement. */
export async function updateOwnedCompany(
  client: DbClient,
  userId: string,
  id: string,
  data: CompanyPatch,
): Promise<boolean> {
  const { count } = await client.company.updateMany({ where: { id, userId }, data });
  return count === 1;
}

export async function deleteOwnedCompany(
  client: DbClient,
  userId: string,
  id: string,
): Promise<boolean> {
  const { count } = await client.company.deleteMany({ where: { id, userId } });
  return count === 1;
}
