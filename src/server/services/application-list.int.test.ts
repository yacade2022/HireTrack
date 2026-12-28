import { describe, expect, it } from "vitest";
import { listApplicationsQuerySchema } from "@/schemas/application";
import { applicationInput, createTestUser, expectOk } from "../../../test/factories";
import { createApplicationForUser, listApplications } from "./application-service";

type Overrides = Parameters<typeof applicationInput>[0];

async function seed(userId: string, rows: Overrides[]) {
  for (const row of rows) expectOk(await createApplicationForUser(userId, applicationInput(row)));
}

/** Same parsing as the page and the API: raw search params in, typed query out. */
function list(userId: string, params: Record<string, string> = {}) {
  return listApplications(userId, listApplicationsQuerySchema.parse(params));
}

const titles = (page: Awaited<ReturnType<typeof list>>) => page.items.map((a) => a.jobTitle);

describe("listApplications", () => {
  it("returns an empty first page for a new user", async () => {
    const user = await createTestUser();
    expect(await list(user.id)).toMatchObject({ items: [], total: 0, page: 1, totalPages: 1 });
  });

  it("searches title, company and location, case-insensitively", async () => {
    const user = await createTestUser();
    await seed(user.id, [
      { jobTitle: "React Developer", companyName: "Doctolib", location: "Paris" },
      { jobTitle: "Backend Engineer", companyName: "Reactive Labs", location: "Lyon" },
      { jobTitle: "Data Engineer", companyName: "Alan", location: "Remote, France" },
    ]);

    expect(titles(await list(user.id, { q: "REACT", sort: "title-asc" }))).toEqual([
      "Backend Engineer",
      "React Developer",
    ]);
    expect(titles(await list(user.id, { q: "france" }))).toEqual(["Data Engineer"]);
  });

  it("treats % and _ in the search as plain characters, not SQL wildcards", async () => {
    const user = await createTestUser();
    await seed(user.id, [
      { jobTitle: "Engineer 100% remote" },
      { jobTitle: "Engineer 1000 remote" },
      { jobTitle: "snake_case fan" },
      { jobTitle: "snakeXcase fan" },
    ]);

    expect(titles(await list(user.id, { q: "100%" }))).toEqual(["Engineer 100% remote"]);
    expect(titles(await list(user.id, { q: "snake_case" }))).toEqual(["snake_case fan"]);
  });

  it("filters by status, work mode and an inclusive applied-date range", async () => {
    const user = await createTestUser();
    await seed(user.id, [
      { jobTitle: "Early", status: "APPLIED", remote: "REMOTE", appliedAt: "2026-01-01" },
      { jobTitle: "Middle", status: "APPLIED", remote: "ONSITE", appliedAt: "2026-02-15" },
      { jobTitle: "Late", status: "INTERVIEW", remote: "REMOTE", appliedAt: "2026-03-31" },
      { jobTitle: "Wish", status: "WISHLIST" },
    ]);

    expect(titles(await list(user.id, { status: "APPLIED", sort: "applied-asc" }))).toEqual([
      "Early",
      "Middle",
    ]);
    expect(titles(await list(user.id, { remote: "REMOTE", sort: "applied-asc" }))).toEqual([
      "Early",
      "Late",
    ]);
    // Both bounds are included, and the wishlist item (no date) is excluded by a date filter.
    expect(
      titles(await list(user.id, { from: "2026-01-01", to: "2026-03-31", sort: "applied-asc" })),
    ).toEqual(["Early", "Middle", "Late"]);
    expect(titles(await list(user.id, { from: "2026-02-01", to: "2026-02-28" }))).toEqual([
      "Middle",
    ]);
  });

  it("paginates without skipping or repeating rows, even when sort keys are equal", async () => {
    const user = await createTestUser();
    // Identical titles: only the id tie-breaker makes the order deterministic.
    await seed(
      user.id,
      Array.from({ length: 7 }, () => ({ jobTitle: "Same title" })),
    );

    const seen: string[] = [];
    for (const page of ["1", "2", "3"]) {
      const result = await list(user.id, { sort: "title-asc", pageSize: "3", page });
      expect(result).toMatchObject({ total: 7, totalPages: 3 });
      seen.push(...result.items.map((a) => a.id));
    }
    expect(seen).toHaveLength(7);
    expect(new Set(seen).size).toBe(7);

    // Past the last page: no rows, but the total still says there is data (the page redirects).
    expect(await list(user.id, { pageSize: "3", page: "9" })).toMatchObject({
      items: [],
      total: 7,
      totalPages: 3,
    });
  });

  it("sorts by company and by salary with missing salaries last", async () => {
    const user = await createTestUser();
    await seed(user.id, [
      { jobTitle: "B", companyName: "beta", salaryMax: 50_000 },
      { jobTitle: "A", companyName: "Alpha", salaryMax: null },
      { jobTitle: "C", companyName: "Gamma", salaryMax: 90_000 },
    ]);

    expect(titles(await list(user.id, { sort: "company-asc" }))).toEqual(["A", "B", "C"]);
    expect(titles(await list(user.id, { sort: "salary-desc" }))).toEqual(["C", "B", "A"]);
  });

  it("sorts titles alphabetically whatever their case", async () => {
    const user = await createTestUser();
    await seed(user.id, [{ jobTitle: "Zoo" }, { jobTitle: "banana" }, { jobTitle: "Apple" }]);

    expect(titles(await list(user.id, { sort: "title-asc" }))).toEqual(["Apple", "banana", "Zoo"]);
  });

  it("never lists another user's applications", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    await seed(owner.id, [{ jobTitle: "Mine" }]);

    expect((await list(other.id, { q: "Mine" })).total).toBe(0);
  });
});
