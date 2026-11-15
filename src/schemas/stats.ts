import { z } from "zod";

/**
 * Period the statistics cover. Applications are included by the date they were sent
 * (`appliedAt`), or by creation date while still on the wishlist.
 */
export const STATS_RANGES = ["30d", "90d", "1y", "all"] as const;
export const statsRangeSchema = z.enum(STATS_RANGES).meta({
  description: "Period covered: last 30 days, 90 days, 12 months, or everything.",
});
export type StatsRange = z.infer<typeof statsRangeSchema>;

export const DEFAULT_STATS_RANGE: StatsRange = "90d";

export const statsQuerySchema = z.object({
  range: statsRangeSchema.default(DEFAULT_STATS_RANGE),
});
export type StatsQuery = z.infer<typeof statsQuerySchema>;

export const STATS_RANGE_LABELS: Record<StatsRange, string> = {
  "30d": "30 days",
  "90d": "90 days",
  "1y": "12 months",
  all: "All time",
};

/** Funnel stages, in order. RESPONDED = the company answered (interview, offer or rejection). */
export const FUNNEL_STAGES = ["APPLIED", "RESPONDED", "INTERVIEW", "OFFER"] as const;
export type FunnelStage = (typeof FUNNEL_STAGES)[number];
