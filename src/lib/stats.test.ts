import { describe, expect, it } from "vitest";
import {
  computeStats,
  daysToFirstResponse,
  MAX_WEEKS,
  rangeStart,
  startOfUtcWeek,
  type StatsRow,
} from "./stats";

const NOW = new Date("2026-11-14T12:00:00Z"); // a Saturday
const d = (value: string) => new Date(value);
const h = (toStatus: StatsRow["status"], at: string) => ({ toStatus, changedAt: d(at) });

function row(overrides: Partial<StatsRow>): StatsRow {
  return {
    status: "APPLIED",
    appliedAt: null,
    createdAt: d("2026-11-01"),
    statusHistory: [],
    ...overrides,
  };
}

describe("date helpers", () => {
  it.each([
    ["2026-11-14T12:00:00Z", "2026-11-09"], // Saturday
    ["2026-11-09T00:00:00Z", "2026-11-09"], // Monday itself
    ["2026-11-15T23:59:59Z", "2026-11-09"], // Sunday belongs to the week before
  ])("startOfUtcWeek(%s) is Monday %s", (input, monday) => {
    expect(startOfUtcWeek(d(input)).toISOString().slice(0, 10)).toBe(monday);
  });

  it("counts today as one of the N days of a range", () => {
    expect(rangeStart("30d", NOW)?.toISOString()).toBe("2026-10-16T00:00:00.000Z");
    expect(rangeStart("all", NOW)).toBeNull();
  });
});

describe("daysToFirstResponse", () => {
  it("measures from appliedAt to the earliest answer", () => {
    const value = daysToFirstResponse(
      row({
        appliedAt: d("2026-10-01"),
        statusHistory: [
          h("APPLIED", "2026-10-01"),
          h("REJECTED", "2026-10-11"),
          h("INTERVIEW", "2026-10-05"),
        ],
      }),
    );
    expect(value).toBe(4);
  });

  it("ignores ghosting, which is not an answer", () => {
    const ghosted = row({
      appliedAt: d("2026-10-01"),
      statusHistory: [h("GHOSTED", "2026-10-20")],
    });
    expect(daysToFirstResponse(ghosted)).toBeNull();
  });

  it("clamps to 0 when the edited apply date is after the answer", () => {
    const edited = row({
      appliedAt: d("2026-10-10"),
      statusHistory: [h("INTERVIEW", "2026-10-01")],
    });
    expect(daysToFirstResponse(edited)).toBe(0);
  });
});

describe("computeStats", () => {
  const rows: StatsRow[] = [
    row({ status: "WISHLIST", createdAt: d("2026-11-10") }),
    row({ appliedAt: d("2026-11-02"), statusHistory: [h("APPLIED", "2026-11-02")] }),
    row({
      status: "OFFER",
      appliedAt: d("2026-10-20"),
      statusHistory: [
        h("APPLIED", "2026-10-20"),
        h("INTERVIEW", "2026-10-24"),
        h("OFFER", "2026-11-05"),
      ],
    }),
    row({
      status: "REJECTED",
      appliedAt: d("2026-10-21"),
      statusHistory: [h("REJECTED", "2026-10-31")],
    }),
    row({
      status: "GHOSTED",
      appliedAt: d("2026-10-22"),
      statusHistory: [h("GHOSTED", "2026-11-12")],
    }),
    // Moved back from INTERVIEW to APPLIED: it still counts as interviewed.
    row({
      appliedAt: d("2026-11-03"),
      statusHistory: [h("INTERVIEW", "2026-11-05"), h("APPLIED", "2026-11-06")],
    }),
  ];
  const stats = computeStats(rows, "30d", NOW);

  it("counts totals", () => {
    expect(stats.totals).toEqual({ tracked: 6, applied: 5, active: 2, offers: 1 });
  });

  it("uses applications sent as the denominator of every rate", () => {
    expect(stats.rates).toEqual({ response: 3 / 5, interview: 2 / 5, offer: 1 / 5 });
  });

  it("averages and takes the median of response times", () => {
    // 4 (offer), 10 (rejected) and 2 (moved back) days
    expect(stats.timeToFirstResponse).toEqual({ averageDays: 5.3, medianDays: 4, sampleSize: 3 });
  });

  it("builds the funnel and the status breakdown in a fixed order", () => {
    expect(stats.funnel.map((step) => [step.stage, step.count])).toEqual([
      ["APPLIED", 5],
      ["RESPONDED", 3],
      ["INTERVIEW", 2],
      ["OFFER", 1],
    ]);
    expect(stats.statusBreakdown.map((entry) => entry.count)).toEqual([1, 2, 0, 1, 1, 1]);
  });

  it("buckets applications per ISO week, empty weeks included", () => {
    expect(
      stats.weekly.map((week) => [week.weekStart.toISOString().slice(0, 10), week.count]),
    ).toEqual([
      ["2026-10-12", 0],
      ["2026-10-19", 3],
      ["2026-10-26", 0],
      ["2026-11-02", 2],
      ["2026-11-09", 0],
    ]);
  });

  it("returns null rates (not 0%) when nothing was applied to", () => {
    const empty = computeStats([], "all", NOW);
    expect(empty.rates).toEqual({ response: null, interview: null, offer: null });
    expect(empty.timeToFirstResponse.averageDays).toBeNull();
    expect(empty.weekly).toHaveLength(1);
  });

  it(`caps the weekly series at ${MAX_WEEKS} weeks`, () => {
    const old = computeStats([row({ appliedAt: d("2020-01-01") })], "all", NOW);
    expect(old.weekly).toHaveLength(MAX_WEEKS);
    expect(old.totals.applied).toBe(1);
  });
});
