import { describe, expect, it } from "vitest";
import { POSITION_STEP, positionAtEnd, positionAtIndex, rebalancedPositions } from "./position";

describe("positionAtIndex", () => {
  it("starts an empty column at one step", () => {
    expect(positionAtIndex([], 0)).toBe(POSITION_STEP);
  });

  it("goes before the first, after the last, or halfway between neighbours", () => {
    const column = [1000, 2000, 3000];
    expect(positionAtIndex(column, 0)).toBe(0);
    expect(positionAtIndex(column, 3)).toBe(4000);
    expect(positionAtIndex(column, 1)).toBe(1500);
  });

  it("clamps out-of-range indexes instead of failing", () => {
    expect(positionAtIndex([1000], 99)).toBe(2000);
    expect(positionAtIndex([1000], -5)).toBe(0);
  });

  it("returns null once neighbours are too close, asking for a rebalance", () => {
    let low = 1000;
    const high = 2000;
    let insertions = 0;
    for (let next = positionAtIndex([low, high], 1); next !== null;) {
      low = next;
      insertions += 1;
      next = positionAtIndex([low, high], 1);
    }
    // Halving a gap of 1000 down to the 1e-6 floor takes about 30 insertions.
    expect(insertions).toBeGreaterThan(20);
    expect(insertions).toBeLessThan(60);
  });
});

describe("rebalancedPositions and positionAtEnd", () => {
  it("spreads cards evenly and appends after the last one", () => {
    expect(rebalancedPositions(3)).toEqual([1000, 2000, 3000]);
    expect(positionAtEnd([])).toBe(1000);
    expect(positionAtEnd([500, 750])).toBe(1750);
  });
});
