import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./safe-redirect";

const ORIGIN = "https://hiretrack.app";

describe("safeRedirectPath (open redirect guard)", () => {
  it.each([
    ["/dashboard/stats?range=30d#top", "/dashboard/stats?range=30d#top"],
    ["https://hiretrack.app/dashboard/profile", "/dashboard/profile"],
  ])("keeps the same-origin target %s", (input, expected) => {
    expect(safeRedirectPath(input, ORIGIN)).toBe(expected);
  });

  it.each([
    "https://evil.example/phish",
    "//evil.example/phish",
    "http://hiretrack.app/dashboard", // another scheme is another origin
    "javascript:alert(1)",
    "",
    null,
    undefined,
  ])("falls back to the dashboard for %s", (input) => {
    expect(safeRedirectPath(input, ORIGIN)).toBe("/dashboard");
  });
});
