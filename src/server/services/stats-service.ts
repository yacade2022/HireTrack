import "server-only";
import { db } from "@/lib/db";
import { computeStats, rangeStart, type ApplicationStats } from "@/lib/stats";
import type { StatsRange } from "@/schemas/stats";
import { findStatsRows } from "@/server/repositories/stats-repository";

/** Statistics of the user's job search over a period. Used by the page and by GET /stats. */
export async function getApplicationStats(
  userId: string,
  range: StatsRange,
  now: Date = new Date(),
): Promise<ApplicationStats> {
  const rows = await findStatsRows(db, userId, rangeStart(range, now));
  return computeStats(rows, range, now);
}
