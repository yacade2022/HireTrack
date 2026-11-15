import { describe, expect, it } from "vitest";
import {
  applicationFormSchema,
  applicationInputSchema,
  applicationPatchSchema,
  listApplicationsQuerySchema,
} from "./application";

describe("applicationInputSchema (POST body)", () => {
  it("only requires job title and company, and fills in the defaults", () => {
    expect(
      applicationInputSchema.parse({ jobTitle: "  Dev  ", companyName: "Acme" }),
    ).toMatchObject({
      jobTitle: "Dev",
      status: "WISHLIST",
      remote: "ONSITE",
      currency: "EUR",
      salaryMin: null,
      appliedAt: null,
    });
  });

  it("reports an inverted salary range on the max field", () => {
    const result = applicationInputSchema.safeParse({
      jobTitle: "Dev",
      companyName: "Acme",
      salaryMin: 60000,
      salaryMax: 50000,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["salaryMax"]);
  });

  it("only accepts http(s) job URLs, so no javascript: link is ever rendered", () => {
    const base = { jobTitle: "Dev", companyName: "Acme" };
    expect(
      applicationInputSchema.safeParse({ ...base, jobUrl: "javascript:alert(1)" }).success,
    ).toBe(false);
    expect(
      applicationInputSchema.safeParse({ ...base, jobUrl: "https://acme.dev/jobs/1" }).success,
    ).toBe(true);
  });
});

describe("applicationPatchSchema (PATCH body)", () => {
  it("adds no defaults, so fields the client left out stay untouched", () => {
    expect(applicationPatchSchema.parse({ jobTitle: "New title" })).toEqual({
      jobTitle: "New title",
    });
  });
});

describe("applicationFormSchema (browser form to domain)", () => {
  const form = {
    jobTitle: "Dev",
    companyName: "Acme",
    status: "APPLIED" as const,
    remote: "REMOTE" as const,
    location: "   ",
    jobUrl: "",
    jobDescription: "",
    salaryMin: "50 000",
    salaryMax: "60,000",
    currency: "EUR" as const,
    appliedAt: "2026-11-01",
  };

  it("turns blank strings into null and separated numbers into integers", () => {
    expect(applicationFormSchema.parse(form)).toMatchObject({
      location: null,
      jobUrl: null,
      salaryMin: 50000,
      salaryMax: 60000,
      appliedAt: "2026-11-01",
    });
  });

  it("rejects a salary that is not a number", () => {
    expect(applicationFormSchema.safeParse({ ...form, salaryMin: "a lot" }).success).toBe(false);
  });

  it.each([
    ["60000", 60000],
    ["60,000", 60000],
    ["60 000", 60000],
    ["60 000", 60000], // narrow no-break space (fr-FR number formatting)
    ["60.000", 60000], // dot as thousands separator (de-DE), not 60
    ["60'000", 60000],
    ["1.200.000", 1200000],
  ])("reads the salary %j as %d", (salaryMin, expected) => {
    const parsed = applicationFormSchema.parse({ ...form, salaryMin, salaryMax: "" });
    expect(parsed.salaryMin).toBe(expected);
  });

  it.each(["50,5", "50.5", "6,00", "60k", "-1"])(
    "rejects the ambiguous or invalid salary %j instead of guessing",
    (salaryMin) => {
      expect(applicationFormSchema.safeParse({ ...form, salaryMin, salaryMax: "" }).success).toBe(
        false,
      );
    },
  );

  it("accepts long text up to the limits and rejects one character more", () => {
    const at = (n: number) => "x".repeat(n);
    expect(applicationFormSchema.safeParse({ ...form, jobTitle: at(160) }).success).toBe(true);
    expect(applicationFormSchema.safeParse({ ...form, jobTitle: at(161) }).success).toBe(false);
    expect(applicationFormSchema.safeParse({ ...form, jobDescription: at(20_000) }).success).toBe(
      true,
    );
    expect(applicationFormSchema.safeParse({ ...form, jobDescription: at(20_001) }).success).toBe(
      false,
    );
  });

  it("rejects a title made only of spaces", () => {
    expect(applicationFormSchema.safeParse({ ...form, jobTitle: "   " }).success).toBe(false);
  });
});

describe("listApplicationsQuerySchema", () => {
  it("coerces paging params and rejects bad ranges", () => {
    expect(listApplicationsQuerySchema.parse({ page: "2" })).toMatchObject({
      page: 2,
      pageSize: 20,
    });
    expect(
      listApplicationsQuerySchema.safeParse({ from: "2026-05-01", to: "2026-01-01" }).success,
    ).toBe(false);
    expect(listApplicationsQuerySchema.safeParse({ pageSize: "500" }).success).toBe(false);
  });
});
