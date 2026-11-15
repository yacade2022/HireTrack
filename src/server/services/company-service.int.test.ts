import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { applicationInput, createTestUser } from "../../../test/factories";
import { createApplicationForUser } from "./application-service";
import {
  createCompanyForUser,
  deleteCompanyForUser,
  updateCompanyForUser,
} from "./company-service";

const company = (name: string) => ({ name, website: null, location: null, notes: null });

async function createCompany(userId: string, name: string) {
  const result = await createCompanyForUser(userId, company(name));
  if (!result.ok) throw new Error(result.error.message);
  return result.data.id;
}

describe("company-service", () => {
  it("refuses a duplicate name for the same user, case-insensitively", async () => {
    const user = await createTestUser();
    await createCompany(user.id, "Doctolib");

    const result = await createCompanyForUser(user.id, company("doctolib"));

    expect(result).toEqual({ ok: false, error: expect.objectContaining({ code: "CONFLICT" }) });
  });

  it("matches names literally: _ and % are not wildcards", async () => {
    const user = await createTestUser();
    const acmeLabs = await createCompany(user.id, "AcmeXLabs");

    // "Acme_Labs" is a different company, not a case-insensitive match of "AcmeXLabs".
    expect((await createCompanyForUser(user.id, company("Acme_Labs"))).ok).toBe(true);
    expect((await createCompanyForUser(user.id, company("Acme%"))).ok).toBe(true);

    const created = await createApplicationForUser(
      user.id,
      applicationInput({ companyName: "Acme_Lab_" }),
    );
    if (!created.ok) throw new Error(created.error.message);
    const application = await db.application.findUniqueOrThrow({
      where: { id: created.data.id },
      select: { company: { select: { id: true, name: true } } },
    });
    expect(application.company.name).toBe("Acme_Lab_");
    expect(application.company.id).not.toBe(acmeLabs);
  });

  it("allows the same name for two different users", async () => {
    const [a, b] = [await createTestUser(), await createTestUser()];
    await createCompany(a.id, "Doctolib");

    expect((await createCompanyForUser(b.id, company("Doctolib"))).ok).toBe(true);
  });

  it("refuses a rename onto another company's name", async () => {
    const user = await createTestUser();
    await createCompany(user.id, "Alan");
    const id = await createCompany(user.id, "Swile");

    const result = await updateCompanyForUser(user.id, id, { name: "ALAN" });

    expect(result).toEqual({ ok: false, error: expect.objectContaining({ code: "CONFLICT" }) });
  });

  it("refuses to delete a company that still has applications", async () => {
    const user = await createTestUser();
    await createApplicationForUser(user.id, applicationInput({ companyName: "Qonto" }));
    const id = await createCompany(user.id, "Unused");
    const qonto = await db.company.findFirstOrThrow({ where: { userId: user.id, name: "Qonto" } });

    expect(await deleteCompanyForUser(user.id, qonto.id)).toEqual({
      ok: false,
      error: expect.objectContaining({
        code: "CONFLICT",
        message: expect.stringContaining("1 application"),
      }),
    });
    expect(await deleteCompanyForUser(user.id, id)).toEqual({ ok: true, data: undefined });
  });
});
