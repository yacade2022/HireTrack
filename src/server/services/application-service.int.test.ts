import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { applicationInput, createTestUser, isoDaysAgo } from "../../../test/factories";
import {
  createApplicationForUser,
  deleteApplicationForUser,
  getApplicationDetail,
  getBoard,
  moveApplicationForUser,
  updateApplicationForUser,
} from "./application-service";

/** Unwraps a successful Result, failing the test with the error otherwise. */
function expectOk<T>(result: { ok: true; data: T } | { ok: false; error: unknown }): T {
  if (!result.ok) throw new Error(`Expected ok, got ${JSON.stringify(result.error)}`);
  return result.data;
}

async function create(userId: string, overrides: Parameters<typeof applicationInput>[0] = {}) {
  return expectOk(await createApplicationForUser(userId, applicationInput(overrides))).id;
}

function columnTitles(board: Awaited<ReturnType<typeof getBoard>>, status: string): string[] {
  return board.filter((a) => a.status === status).map((a) => a.jobTitle);
}

describe("createApplicationForUser", () => {
  it("creates the company, the first history row and no reminder for a wishlist item", async () => {
    const user = await createTestUser();
    const id = await create(user.id);

    const application = await db.application.findUniqueOrThrow({
      where: { id },
      include: { company: true, statusHistory: true, reminders: true },
    });
    expect(application.status).toBe("WISHLIST");
    expect(application.appliedAt).toBeNull();
    expect(application.company.name).toBe("Qonto");
    expect(application.statusHistory).toEqual([
      expect.objectContaining({ fromStatus: null, toStatus: "WISHLIST" }),
    ]);
    expect(application.reminders).toEqual([]);
  });

  it("reuses an existing company whatever the case of the name", async () => {
    const user = await createTestUser();
    await create(user.id, { companyName: "Qonto" });
    await create(user.id, { companyName: "QONTO" });

    expect(await db.company.count({ where: { userId: user.id } })).toBe(1);
  });

  it("records today as appliedAt and schedules a follow-up when created as APPLIED", async () => {
    const user = await createTestUser({ followUpDays: 5 });
    const id = await create(user.id, { status: "APPLIED" });

    const application = await db.application.findUniqueOrThrow({
      where: { id },
      include: { reminders: true },
    });
    expect(application.appliedAt?.toISOString().slice(0, 10)).toBe(isoDaysAgo(0));
    expect(application.reminders).toHaveLength(1);
    const dueInDays =
      (application.reminders[0]!.dueAt.getTime() - application.appliedAt!.getTime()) / 86_400_000;
    expect(dueInDays).toBe(5);
  });

  it("does not fail when two requests create the same new company at once", async () => {
    const user = await createTestUser();
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        createApplicationForUser(
          user.id,
          applicationInput({ jobTitle: `Job ${i}`, companyName: "Alan" }),
        ),
      ),
    );

    expect(results.every((r) => r.ok)).toBe(true);
    expect(await db.company.count({ where: { userId: user.id } })).toBe(1);
  });

  it("appends each new card at the end of its column", async () => {
    const user = await createTestUser();
    for (const jobTitle of ["First", "Second", "Third"]) await create(user.id, { jobTitle });

    expect(columnTitles(await getBoard(user.id), "WISHLIST")).toEqual(["First", "Second", "Third"]);
  });
});

describe("ownership", () => {
  it("hides another user's application behind NOT_FOUND for every operation", async () => {
    const owner = await createTestUser();
    const intruder = await createTestUser();
    const id = await create(owner.id);
    const notFound = { ok: false, error: expect.objectContaining({ code: "NOT_FOUND" }) };

    expect(await getApplicationDetail(intruder.id, id)).toEqual(notFound);
    expect(await updateApplicationForUser(intruder.id, id, { jobTitle: "Hacked" })).toEqual(
      notFound,
    );
    expect(
      await moveApplicationForUser(intruder.id, { id, toStatus: "OFFER", toIndex: 0 }),
    ).toEqual(notFound);
    expect(await deleteApplicationForUser(intruder.id, id)).toEqual(notFound);

    const untouched = await db.application.findUniqueOrThrow({ where: { id } });
    expect(untouched.jobTitle).toBe("Backend Engineer");
    expect(untouched.status).toBe("WISHLIST");
  });
});

describe("updateApplicationForUser", () => {
  it("checks a single salary bound against the one already stored", async () => {
    const user = await createTestUser();
    const id = await create(user.id, { salaryMin: 50_000, salaryMax: 60_000 });

    const result = await updateApplicationForUser(user.id, id, { salaryMin: 70_000 });

    expect(result).toEqual({
      ok: false,
      error: expect.objectContaining({
        code: "VALIDATION_ERROR",
        fieldErrors: { salaryMin: [expect.any(String)] },
      }),
    });
  });

  it("leaves fields absent from the patch unchanged", async () => {
    const user = await createTestUser();
    const id = await create(user.id, { location: "Paris", remote: "HYBRID" });

    expectOk(await updateApplicationForUser(user.id, id, { jobTitle: "Staff Engineer" }));

    const updated = await db.application.findUniqueOrThrow({ where: { id } });
    expect(updated).toMatchObject({
      jobTitle: "Staff Engineer",
      location: "Paris",
      remote: "HYBRID",
    });
  });

  it("logs a status change and reschedules the reminder when appliedAt moves", async () => {
    const user = await createTestUser({ followUpDays: 7 });
    const id = await create(user.id);

    expectOk(
      await updateApplicationForUser(user.id, id, { status: "APPLIED", appliedAt: isoDaysAgo(3) }),
    );
    expectOk(await updateApplicationForUser(user.id, id, { appliedAt: isoDaysAgo(10) }));

    const history = await db.statusHistory.findMany({
      where: { applicationId: id },
      orderBy: { changedAt: "asc" },
    });
    expect(history.map((h) => [h.fromStatus, h.toStatus])).toEqual([
      [null, "WISHLIST"],
      ["WISHLIST", "APPLIED"],
    ]);
    const reminders = await db.reminder.findMany({ where: { applicationId: id } });
    expect(reminders).toHaveLength(1);
    expect(reminders[0]!.dueAt.toISOString().slice(0, 10)).toBe(isoDaysAgo(3));
  });
});

describe("moveApplicationForUser", () => {
  it("inserts the card at the requested index of the target column", async () => {
    const user = await createTestUser();
    const ids: Record<string, string> = {};
    for (const jobTitle of ["A", "B", "C"]) ids[jobTitle] = await create(user.id, { jobTitle });

    // Within a column: C goes first.
    expectOk(
      await moveApplicationForUser(user.id, { id: ids.C!, toStatus: "WISHLIST", toIndex: 0 }),
    );
    expect(columnTitles(await getBoard(user.id), "WISHLIST")).toEqual(["C", "A", "B"]);

    // Across columns, then between two cards.
    expectOk(
      await moveApplicationForUser(user.id, { id: ids.A!, toStatus: "APPLIED", toIndex: 0 }),
    );
    expectOk(
      await moveApplicationForUser(user.id, { id: ids.B!, toStatus: "APPLIED", toIndex: 0 }),
    );
    expectOk(
      await moveApplicationForUser(user.id, { id: ids.C!, toStatus: "APPLIED", toIndex: 1 }),
    );
    expect(columnTitles(await getBoard(user.id), "APPLIED")).toEqual(["B", "C", "A"]);
  });

  it("clamps an out-of-range index to the end of the column", async () => {
    const user = await createTestUser();
    const first = await create(user.id, { jobTitle: "First" });
    await create(user.id, { jobTitle: "Second" });

    expectOk(
      await moveApplicationForUser(user.id, { id: first, toStatus: "WISHLIST", toIndex: 999 }),
    );
    expect(columnTitles(await getBoard(user.id), "WISHLIST")).toEqual(["Second", "First"]);
  });

  it("keeps a correct order after many inserts at the same spot (rebalancing)", async () => {
    const user = await createTestUser();
    await create(user.id, { jobTitle: "anchor", status: "OFFER" });
    await create(user.id, { jobTitle: "last", status: "OFFER" });

    // Repeatedly inserting at index 1 halves the gap each time until floats run out.
    const inserted: string[] = [];
    for (let i = 0; i < 60; i++) {
      const id = await create(user.id, { jobTitle: `n${i}` });
      expectOk(await moveApplicationForUser(user.id, { id, toStatus: "OFFER", toIndex: 1 }));
      inserted.unshift(`n${i}`);
    }

    const column = columnTitles(await getBoard(user.id), "OFFER");
    expect(column).toEqual(["anchor", ...inserted, "last"]);
  });

  it("moves status, history and reminder together", async () => {
    const user = await createTestUser();
    const id = await create(user.id);

    expectOk(await moveApplicationForUser(user.id, { id, toStatus: "APPLIED", toIndex: 0 }));
    let application = await db.application.findUniqueOrThrow({
      where: { id },
      include: { reminders: true },
    });
    expect(application.status).toBe("APPLIED");
    expect(application.appliedAt).not.toBeNull();
    expect(application.reminders).toHaveLength(1);

    // The company answered: the pending follow-up is no longer relevant.
    expectOk(await moveApplicationForUser(user.id, { id, toStatus: "INTERVIEW", toIndex: 0 }));
    application = await db.application.findUniqueOrThrow({
      where: { id },
      include: { reminders: true },
    });
    expect(application.reminders).toEqual([]);
    expect(await db.statusHistory.count({ where: { applicationId: id } })).toBe(3);
  });
});

describe("deleteApplicationForUser", () => {
  it("removes the application with its history, notes and reminders", async () => {
    const user = await createTestUser();
    const id = await create(user.id, { status: "APPLIED" });
    await db.note.create({ data: { applicationId: id, content: "Called the recruiter" } });

    expectOk(await deleteApplicationForUser(user.id, id));

    expect(await db.application.count()).toBe(0);
    expect(await db.statusHistory.count()).toBe(0);
    expect(await db.note.count()).toBe(0);
    expect(await db.reminder.count()).toBe(0);
    // The company stays: it can hold other applications.
    expect(await db.company.count()).toBe(1);
  });
});
