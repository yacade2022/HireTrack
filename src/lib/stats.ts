import type { ApplicationStatus } from "@/generated/prisma/enums";
import { APPLICATION_STATUSES } from "@/lib/application-meta";
import { FUNNEL_STAGES, type FunnelStage, type StatsRange } from "@/schemas/stats";

/*
 * Statistics are computed here, in plain TypeScript, from a small projection of the user's
 * applications. A personal job search is at most a few hundred rows, so one indexed query plus
 * an in-memory pass is fast, and keeping the maths out of SQL makes every definition below
 * readable and unit-testable with no database (`now` is injected for the same reason).
 *
 * Definitions:
 * - applied: the application has an `appliedAt` date (anything that left the wishlist).
 * - responded: it ever reached INTERVIEW, OFFER or REJECTED. GHOSTED is the user's own
 *   verdict that no answer came, so it is not a response.
 * - interview / offer: it ever reached that stage (an offer implies an interview).
 * Rates use "applied" as denominator and are null when nothing was applied to yet,
 * so the UI shows "—" instead of a misleading 0%.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
/** The weekly chart never shows more than a year of bars; older weeks stay in the totals. */
export const MAX_WEEKS = 52;

const RANGE_DAYS: Record<Exclude<StatsRange, "all">, number> = { "30d": 30, "90d": 90, "1y": 365 };

const RESPONSE_STATUSES: ReadonlySet<ApplicationStatus> = new Set([
  "INTERVIEW",
  "OFFER",
  "REJECTED",
]);
const INTERVIEW_STATUSES: ReadonlySet<ApplicationStatus> = new Set(["INTERVIEW", "OFFER"]);

/** What the repository loads for each application. */
export type StatsRow = {
  status: ApplicationStatus;
  appliedAt: Date | null;
  createdAt: Date;
  statusHistory: ReadonlyArray<{ toStatus: ApplicationStatus; changedAt: Date }>;
};

export type ApplicationStats = {
  range: StatsRange;
  /** First day included (UTC midnight), null for "all". */
  from: Date | null;
  to: Date;
  totals: {
    /** Every application in the period, wishlist included. */
    tracked: number;
    applied: number;
    /** Still in progress: APPLIED or INTERVIEW. */
    active: number;
    offers: number;
  };
  rates: { response: number | null; interview: number | null; offer: number | null };
  timeToFirstResponse: {
    averageDays: number | null;
    medianDays: number | null;
    /** How many applications the averages are based on. */
    sampleSize: number;
  };
  funnel: Array<{ stage: FunnelStage; count: number }>;
  statusBreakdown: Array<{ status: ApplicationStatus; count: number }>;
  /** Applications sent per ISO week (Monday, UTC), oldest first, empty weeks included. */
  weekly: Array<{ weekStart: Date; count: number }>;
};

// ─── Date helpers (all UTC) ───────────────────────────────────────────────────

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Monday 00:00 UTC of the ISO week containing `date`. */
export function startOfUtcWeek(date: Date): Date {
  const day = startOfUtcDay(date);
  const daysSinceMonday = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - daysSinceMonday * DAY_MS);
}

/** First day included in a range; the current day counts as one of the N days. */
export function rangeStart(range: StatsRange, now: Date): Date | null {
  if (range === "all") return null;
  return new Date(startOfUtcDay(now).getTime() - (RANGE_DAYS[range] - 1) * DAY_MS);
}

// ─── Small maths ──────────────────────────────────────────────────────────────

function ratio(part: number, whole: number): number | null {
  return whole === 0 ? null : part / whole;
}

function roundTo1(value: number): number {
  return Math.round(value * 10) / 10;
}

function median(sorted: readonly number[]): number | null {
  if (sorted.length === 0) return null;
  const middle = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2 === 1
      ? (sorted[middle] ?? 0)
      : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
  return roundTo1(value);
}

// ─── Per-application facts ────────────────────────────────────────────────────

/** Every status the application has been in, including the current one. */
function reachedStatuses(row: StatsRow): Set<ApplicationStatus> {
  const reached = new Set(row.statusHistory.map((entry) => entry.toStatus));
  reached.add(row.status);
  return reached;
}

function reachedAny(reached: Set<ApplicationStatus>, targets: ReadonlySet<ApplicationStatus>) {
  for (const status of reached) if (targets.has(status)) return true;
  return false;
}

/**
 * Days between applying and the first answer, or null if there was none. Clamped at 0:
 * `appliedAt` is a calendar date the user can edit, so it may be later than the answer
 * that was recorded.
 */
export function daysToFirstResponse(row: StatsRow): number | null {
  if (!row.appliedAt) return null;
  let first: number | null = null;
  for (const entry of row.statusHistory) {
    if (!RESPONSE_STATUSES.has(entry.toStatus)) continue;
    const time = entry.changedAt.getTime();
    if (first === null || time < first) first = time;
  }
  if (first === null) return null;
  return Math.max(0, (first - row.appliedAt.getTime()) / DAY_MS);
}

function weeklyCounts(applied: readonly Date[], from: Date | null, now: Date) {
  const lastWeek = startOfUtcWeek(now).getTime();
  const earliest =
    from ?? applied.reduce<Date | null>((min, d) => (!min || d < min ? d : min), null);
  let firstWeek = startOfUtcWeek(earliest ?? now).getTime();
  firstWeek = Math.max(firstWeek, lastWeek - (MAX_WEEKS - 1) * WEEK_MS);

  const counts = new Map<number, number>();
  for (let week = firstWeek; week <= lastWeek; week += WEEK_MS) counts.set(week, 0);
  for (const date of applied) {
    const week = startOfUtcWeek(date).getTime();
    const current = counts.get(week);
    if (current !== undefined) counts.set(week, current + 1);
  }
  return [...counts].map(([week, count]) => ({ weekStart: new Date(week), count }));
}

// ─── Entry point ──────────────────────────────────────────────────────────────

/**
 * `rows` must already be limited to the period (the repository filters with the same
 * `rangeStart`), so this function only aggregates.
 */
export function computeStats(
  rows: readonly StatsRow[],
  range: StatsRange,
  now: Date = new Date(),
): ApplicationStats {
  const from = rangeStart(range, now);

  let applied = 0;
  let responded = 0;
  let interviews = 0;
  let offers = 0;
  let active = 0;
  const responseDays: number[] = [];
  const appliedDates: Date[] = [];
  const byStatus = new Map<ApplicationStatus, number>(
    APPLICATION_STATUSES.map((status) => [status, 0]),
  );

  for (const row of rows) {
    byStatus.set(row.status, (byStatus.get(row.status) ?? 0) + 1);
    if (row.status === "APPLIED" || row.status === "INTERVIEW") active += 1;
    if (!row.appliedAt) continue;

    applied += 1;
    appliedDates.push(row.appliedAt);
    const reached = reachedStatuses(row);
    if (reachedAny(reached, RESPONSE_STATUSES)) responded += 1;
    if (reachedAny(reached, INTERVIEW_STATUSES)) interviews += 1;
    if (reached.has("OFFER")) offers += 1;

    const days = daysToFirstResponse(row);
    if (days !== null) responseDays.push(days);
  }

  responseDays.sort((a, b) => a - b);
  const totalDays = responseDays.reduce((sum, days) => sum + days, 0);
  const funnelCounts: Record<FunnelStage, number> = {
    APPLIED: applied,
    RESPONDED: responded,
    INTERVIEW: interviews,
    OFFER: offers,
  };

  return {
    range,
    from,
    to: startOfUtcDay(now),
    totals: { tracked: rows.length, applied, active, offers },
    rates: {
      response: ratio(responded, applied),
      interview: ratio(interviews, applied),
      offer: ratio(offers, applied),
    },
    timeToFirstResponse: {
      averageDays: responseDays.length ? roundTo1(totalDays / responseDays.length) : null,
      medianDays: median(responseDays),
      sampleSize: responseDays.length,
    },
    funnel: FUNNEL_STAGES.map((stage) => ({ stage, count: funnelCounts[stage] })),
    statusBreakdown: APPLICATION_STATUSES.map((status) => ({
      status,
      count: byStatus.get(status) ?? 0,
    })),
    weekly: weeklyCounts(appliedDates, from, now),
  };
}
