import { describe, expect, it } from "vitest";
import { applicationInput, createTestUser, expectOk, isoDaysAgo } from "../../../test/factories";
import { createApplicationForUser, moveApplicationForUser } from "./application-service";
import { getApplicationStats } from "./stats-service";

async function create(userId: string, overrides: Parameters<typeof applicationInput>[0]) {
  return expectOk(await createApplicationForUser(userId, applicationInput(overrides))).id;
}

describe("getApplicationStats", () => {
  it("returns empty totals and no rates (not 0%) for a user without data", async () => {
    const user = await createTestUser();
    const stats = await getApplicationStats(user.id, "30d");

    expect(stats.totals).toEqual({ tracked: 0, applied: 0, active: 0, offers: 0 });
    expect(stats.rates).toEqual({ response: null, interview: null, offer: null });
    expect(stats.timeToFirstResponse).toEqual({
      averageDays: null,
      medianDays: null,
      sampleSize: 0,
    });
    // Every week of the period is present, so the chart has a stable x-axis.
    expect(stats.weekly.length).toBeGreaterThanOrEqual(5);
    expect(stats.weekly.every((week) => week.count === 0)).toBe(true);
  });

  it("computes totals, rates and response time from real rows, scoped by period and user", async () => {
    const user = await createTestUser();
    const answered = await create(user.id, { status: "APPLIED", appliedAt: isoDaysAgo(10) });
    await create(user.id, { status: "APPLIED", appliedAt: isoDaysAgo(5) });
    await create(user.id, { status: "WISHLIST" });
    const old = await create(user.id, { status: "APPLIED", appliedAt: isoDaysAgo(200) });
    // The company answers today (history rows are timestamped now).
    expectOk(
      await moveApplicationForUser(user.id, { id: answered, toStatus: "INTERVIEW", toIndex: 0 }),
    );
    expectOk(await moveApplicationForUser(user.id, { id: old, toStatus: "REJECTED", toIndex: 0 }));

    // Noise from another user must not count.
    const other = await createTestUser();
    await create(other.id, { status: "OFFER", appliedAt: isoDaysAgo(3) });

    const recent = await getApplicationStats(user.id, "90d");
    expect(recent.totals).toEqual({ tracked: 3, applied: 2, active: 2, offers: 0 });
    expect(recent.rates).toEqual({ response: 0.5, interview: 0.5, offer: 0 });
    expect(recent.timeToFirstResponse.sampleSize).toBe(1);
    // Applied at midnight 10 days ago, answered some time today.
    expect(recent.timeToFirstResponse.averageDays).toBeGreaterThanOrEqual(10);
    expect(recent.timeToFirstResponse.averageDays).toBeLessThanOrEqual(11);
    expect(recent.weekly.reduce((sum, week) => sum + week.count, 0)).toBe(2);

    const allTime = await getApplicationStats(user.id, "all");
    expect(allTime.totals).toMatchObject({ tracked: 4, applied: 3 });
    expect(allTime.funnel).toEqual([
      { stage: "APPLIED", count: 3 },
      { stage: "RESPONDED", count: 2 },
      { stage: "INTERVIEW", count: 1 },
      { stage: "OFFER", count: 0 },
    ]);
  });
});
