import { describe, expect, it } from "vitest";
import { formatDays, formatPercent, formatSalaryRange, toDateInputValue } from "./format";

describe("formatSalaryRange", () => {
  it.each([
    [50000, 60000, "€50K – €60K"],
    [55000, 55000, "€55K"],
    [50000, null, "from €50K"],
    [null, 60000, "up to €60K"],
    [null, null, null],
    [999, null, "from €999"],
    [62_500, null, "from €62.5K"],
    // Rounding to one decimal must not produce "€1,000K".
    [999_949, null, "from €999.9K"],
    [999_950, null, "from €1M"],
    [1_250_000, 10_000_000, "€1.3M – €10M"],
  ])("(%s, %s) gives %s", (min, max, expected) => {
    expect(formatSalaryRange(min, max, "EUR")).toBe(expected);
  });
});

describe("small formatters", () => {
  it("formats rates, durations and date input values", () => {
    expect(formatPercent(0.4166)).toBe("42%");
    expect(formatPercent(null)).toBe("—");
    expect(formatDays(1)).toBe("1 day");
    expect(formatDays(3.5)).toBe("3.5 days");
    expect(toDateInputValue(new Date("2026-11-14T00:00:00Z"))).toBe("2026-11-14");
    expect(toDateInputValue(null)).toBe("");
  });
});
