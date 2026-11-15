import "server-only";
import type { ApplicationStatus, Prisma, PrismaClient } from "@/generated/prisma/client";
import type { ApplicationSort, ListApplicationsQuery } from "@/schemas/application";
import type { DbClient } from "./db-client";
import { escapeLike } from "./like-pattern";

/*
 * Every query filters on userId. This is the IDOR guard: an id coming from the client is never
 * enough on its own to reach a row, so another user's application is simply "not found".
 */

// ─── Read models ──────────────────────────────────────────────────────────────

const summarySelect = {
  id: true,
  jobTitle: true,
  status: true,
  remote: true,
  location: true,
  salaryMin: true,
  salaryMax: true,
  currency: true,
  appliedAt: true,
  position: true,
  createdAt: true,
  updatedAt: true,
  company: { select: { id: true, name: true } },
} satisfies Prisma.ApplicationSelect;

export type ApplicationSummary = Prisma.ApplicationGetPayload<{ select: typeof summarySelect }>;

const detailSelect = {
  ...summarySelect,
  jobUrl: true,
  jobDescription: true,
  notes: { select: { id: true, content: true, createdAt: true }, orderBy: { createdAt: "desc" } },
  statusHistory: {
    select: { id: true, fromStatus: true, toStatus: true, changedAt: true },
    orderBy: { changedAt: "asc" },
  },
} satisfies Prisma.ApplicationSelect;

export type ApplicationDetail = Prisma.ApplicationGetPayload<{ select: typeof detailSelect }>;

/** Minimal row used by write operations. */
export type OwnedApplication = {
  id: string;
  status: ApplicationStatus;
  appliedAt: Date | null;
  salaryMin: number | null;
  salaryMax: number | null;
};

// ─── Queries ──────────────────────────────────────────────────────────────────

/** All cards of the board, already in column order (index userId, status, position). */
export function findBoardApplications(
  client: DbClient,
  userId: string,
): Promise<ApplicationSummary[]> {
  return client.application.findMany({
    where: { userId },
    select: summarySelect,
    orderBy: [{ status: "asc" }, { position: "asc" }, { createdAt: "asc" }],
  });
}

export function findApplicationDetail(
  client: DbClient,
  userId: string,
  id: string,
): Promise<ApplicationDetail | null> {
  return client.application.findFirst({ where: { id, userId }, select: detailSelect });
}

export function findOwnedApplication(
  client: DbClient,
  userId: string,
  id: string,
): Promise<OwnedApplication | null> {
  return client.application.findFirst({
    where: { id, userId },
    select: { id: true, status: true, appliedAt: true, salaryMin: true, salaryMax: true },
  });
}

const SORT_ORDER: Record<ApplicationSort, Prisma.ApplicationOrderByWithRelationInput[]> = {
  "updated-desc": [{ updatedAt: "desc" }],
  "created-desc": [{ createdAt: "desc" }],
  "created-asc": [{ createdAt: "asc" }],
  "applied-desc": [{ appliedAt: { sort: "desc", nulls: "last" } }],
  "applied-asc": [{ appliedAt: { sort: "asc", nulls: "last" } }],
  "title-asc": [{ jobTitle: "asc" }],
  "company-asc": [{ company: { name: "asc" } }, { jobTitle: "asc" }],
  "salary-desc": [{ salaryMax: { sort: "desc", nulls: "last" } }],
};

function buildListWhere(
  userId: string,
  query: ListApplicationsQuery,
): Prisma.ApplicationWhereInput {
  const where: Prisma.ApplicationWhereInput = { userId };
  if (query.status) where.status = query.status;
  if (query.remote) where.remote = query.remote;
  if (query.q) {
    const text = escapeLike(query.q);
    where.OR = [
      { jobTitle: { contains: text, mode: "insensitive" } },
      { company: { name: { contains: text, mode: "insensitive" } } },
      { location: { contains: text, mode: "insensitive" } },
    ];
  }
  if (query.from || query.to) {
    where.appliedAt = {
      ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
      ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
    };
  }
  return where;
}

/** One page of results plus the total count, read in a single transaction (consistent pair). */
export async function findApplicationsPage(
  client: PrismaClient,
  userId: string,
  query: ListApplicationsQuery,
): Promise<{ items: ApplicationSummary[]; total: number }> {
  const where = buildListWhere(userId, query);
  const [items, total] = await client.$transaction([
    client.application.findMany({
      where,
      select: summarySelect,
      // id as a final tie-breaker keeps pagination stable when sort keys are equal.
      orderBy: [...SORT_ORDER[query.sort], { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    client.application.count({ where }),
  ]);
  return { items, total };
}

/** Positions of the cards in a column, ascending, optionally leaving one card out. */
export function findColumnPositions(
  client: DbClient,
  userId: string,
  status: ApplicationStatus,
  excludeId?: string,
): Promise<Array<{ id: string; position: number }>> {
  return client.application.findMany({
    where: { userId, status, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true, position: true },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
}

// ─── Writes ───────────────────────────────────────────────────────────────────

export function createApplication(
  client: DbClient,
  data: Prisma.ApplicationUncheckedCreateInput,
): Promise<{ id: string }> {
  return client.application.create({ data, select: { id: true } });
}

/** Caller must have verified ownership (findOwnedApplication) inside the same transaction. */
export function updateApplication(
  client: DbClient,
  id: string,
  data: Prisma.ApplicationUncheckedUpdateInput,
): Promise<{ id: string }> {
  return client.application.update({ where: { id }, data, select: { id: true } });
}

export async function setPositions(
  client: DbClient,
  rows: ReadonlyArray<{ id: string; position: number }>,
): Promise<void> {
  for (const row of rows) {
    await client.application.update({ where: { id: row.id }, data: { position: row.position } });
  }
}

/**
 * Ownership check and delete in one statement: deleteMany matches 0 rows when the id belongs
 * to someone else, so there is no window between "check" and "delete".
 */
export async function deleteOwnedApplication(
  client: DbClient,
  userId: string,
  id: string,
): Promise<boolean> {
  const { count } = await client.application.deleteMany({ where: { id, userId } });
  return count === 1;
}

export function createStatusHistory(
  client: DbClient,
  data: {
    applicationId: string;
    fromStatus: ApplicationStatus | null;
    toStatus: ApplicationStatus;
  },
): Promise<unknown> {
  return client.statusHistory.create({ data });
}
