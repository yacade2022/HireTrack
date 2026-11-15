import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createNoteSchema } from "@/schemas/application";
import { applicationInput, createTestUser, errorCode, expectOk } from "../../../test/factories";
import {
  createApplicationForUser,
  getApplicationDetail,
  moveApplicationForUser,
  updateApplicationForUser,
} from "./application-service";
import { addNote, deleteNote, listNotes } from "./note-service";

async function createApplication(userId: string, status: "WISHLIST" | "APPLIED" = "WISHLIST") {
  return expectOk(await createApplicationForUser(userId, applicationInput({ status }))).id;
}

describe("notes", () => {
  it("adds trimmed notes and lists them newest first", async () => {
    const user = await createTestUser();
    const applicationId = await createApplication(user.id);

    const input = createNoteSchema.parse({ applicationId, content: "  First call  " });
    const first = expectOk(await addNote(user.id, input));
    expect(first.content).toBe("First call");
    // createdAt has millisecond precision: make sure the second note is strictly newer.
    await new Promise((resolve) => setTimeout(resolve, 5));
    expectOk(await addNote(user.id, { applicationId, content: "Second call" }));

    const notes = expectOk(await listNotes(user.id, applicationId));
    expect(notes.map((note) => note.content)).toEqual(["Second call", "First call"]);
  });

  it("keeps a 5,000-character note intact, line breaks included", async () => {
    const user = await createTestUser();
    const applicationId = await createApplication(user.id);
    const content = `${"a".repeat(2_000)}\n\n${"b".repeat(2_998)}`;

    const parsed = createNoteSchema.parse({ applicationId, content });
    expectOk(await addNote(user.id, parsed));
    const [note] = expectOk(await listNotes(user.id, applicationId));
    expect(note?.content).toBe(content);
    expect(createNoteSchema.safeParse({ applicationId, content: `${content}x` }).success).toBe(
      false,
    );
  });

  it("refuses to read, add or delete notes on another user's application", async () => {
    const owner = await createTestUser();
    const intruder = await createTestUser();
    const applicationId = await createApplication(owner.id);
    const note = expectOk(await addNote(owner.id, { applicationId, content: "Private" }));

    expect(errorCode(await listNotes(intruder.id, applicationId))).toBe("NOT_FOUND");
    expect(errorCode(await addNote(intruder.id, { applicationId, content: "Hi" }))).toBe(
      "NOT_FOUND",
    );
    expect(errorCode(await deleteNote(intruder.id, note.id))).toBe("NOT_FOUND");
    expect(await db.note.count({ where: { applicationId } })).toBe(1);

    expectOk(await deleteNote(owner.id, note.id));
    expect(await db.note.count({ where: { applicationId } })).toBe(0);
    // Deleting twice is a clean NOT_FOUND, not a crash.
    expect(errorCode(await deleteNote(owner.id, note.id))).toBe("NOT_FOUND");
  });
});

describe("status history", () => {
  it("records each real status change once, in order, and ignores reorders and no-op updates", async () => {
    const user = await createTestUser();
    const id = await createApplication(user.id, "APPLIED");
    const other = await createApplication(user.id, "APPLIED");

    // Reordering inside the same column is not a status change.
    expectOk(await moveApplicationForUser(user.id, { id, toStatus: "APPLIED", toIndex: 1 }));
    // Neither is a PATCH that repeats the current status.
    expectOk(await updateApplicationForUser(user.id, id, { status: "APPLIED" }));
    expectOk(await moveApplicationForUser(user.id, { id, toStatus: "INTERVIEW", toIndex: 0 }));
    expectOk(await updateApplicationForUser(user.id, id, { status: "OFFER" }));

    const { statusHistory } = expectOk(await getApplicationDetail(user.id, id));
    expect(statusHistory.map(({ fromStatus, toStatus }) => [fromStatus, toStatus])).toEqual([
      [null, "APPLIED"],
      ["APPLIED", "INTERVIEW"],
      ["INTERVIEW", "OFFER"],
    ]);
    // The other card was never touched.
    const untouched = expectOk(await getApplicationDetail(user.id, other));
    expect(untouched.statusHistory).toHaveLength(1);
  });
});
