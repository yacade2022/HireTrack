import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { StatsRow } from "@/lib/stats";
import type { DbClient } from "./db-client";

const statsSelect = {
  status: true,
  appliedAt: true,
  createdAt: true,
  statusHistory: { select: { toStatus: true, changedAt: true } },
} satisfies Prisma.ApplicationSelect;

/**
 * The minimal projection statistics need, for one user and one period. An application
 * belongs to the period by the date it was sent, or by its creation date while it is still
 * on the wishlist (it has no `appliedAt`). Uses the (userId, createdAt) index for the scope;
 * history rows come from the (applicationId, changedAt) index.
 */
export function findStatsRows(
  client: DbClient,
  userId: string,
  from: Date | null,
): Promise<StatsRow[]> {
  const where: Prisma.ApplicationWhereInput = from
    ? {
        userId,
        OR: [{ appliedAt: { gte: from } }, { appliedAt: null, createdAt: { gte: from } }],
      }
    : { userId };
  return client.application.findMany({ where, select: statsSelect });
}
