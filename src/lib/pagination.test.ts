import { describe, expect, it } from "vitest";
import { pageHref, paginate } from "./pagination";

describe("paginate", () => {
  it("always reports at least one page, even for an empty list", () => {
    expect(paginate([], 0, 1, 20)).toMatchObject({ total: 0, totalPages: 1 });
    expect(paginate([], 41, 3, 20)).toMatchObject({ totalPages: 3 });
    expect(paginate([], 40, 2, 20)).toMatchObject({ totalPages: 2 });
  });
});

describe("pageHref", () => {
  it("keeps the filters, replaces the page and drops page=1", () => {
    const params = { q: "react dev", status: "APPLIED", page: "4", remote: undefined };
    expect(pageHref("/dashboard/applications", params, 2)).toBe(
      "/dashboard/applications?q=react+dev&status=APPLIED&page=2",
    );
    expect(pageHref("/dashboard/applications", params, 1)).toBe(
      "/dashboard/applications?q=react+dev&status=APPLIED",
    );
    expect(pageHref("/dashboard/applications", {}, 1)).toBe("/dashboard/applications");
  });
});
