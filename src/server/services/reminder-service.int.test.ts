import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { applicationInput, createTestUser, isoDaysAgo } from "../../../test/factories";
import { createApplicationForUser, moveApplicationForUser } from "./application-service";
import {
  findFollowUpRecipients,
  loadFollowUpDigest,
  markFollowUpsSent,
  saveReminderSettings,
} from "./reminder-service";

async function createApplied(userId: string, daysAgo: number, jobTitle = "Backend Engineer") {
  const result = await createApplicationForUser(
    userId,
    applicationInput({ jobTitle, status: "APPLIED", appliedAt: isoDaysAgo(daysAgo) }),
  );
  if (!result.ok) throw new Error(result.error.message);
  return result.data.id;
}

describe("daily follow-up job", () => {
  it("finds users with due reminders and builds their digest", async () => {
    const late = await createTestUser({ followUpDays: 7 });
    const onTime = await createTestUser({ followUpDays: 7 });
    await createApplied(late.id, 8, "Late one");
    await createApplied(late.id, 2, "Not yet");
    await createApplied(onTime.id, 3);

    const now = new Date();
    expect(await findFollowUpRecipients(now)).toEqual([late.id]);

    const digest = await loadFollowUpDigest(late.id, now);
    expect(digest).toMatchObject({ to: late.email, items: [{ jobTitle: "Late one" }] });
  });

  it("never sends the same reminder twice", async () => {
    const user = await createTestUser({ followUpDays: 7 });
    await createApplied(user.id, 10);
    const now = new Date();

    const digest = await loadFollowUpDigest(user.id, now);
    const ids = digest!.items.map((item) => item.reminderId);
    expect(await markFollowUpsSent(ids, now)).toBe(1);
    // A retried step (same ids) must not count them again.
    expect(await markFollowUpsSent(ids, now)).toBe(0);

    expect(await findFollowUpRecipients(now)).toEqual([]);
    expect(await loadFollowUpDigest(user.id, now)).toBeNull();
  });

  it("skips users who turned reminders off", async () => {
    const user = await createTestUser();
    await createApplied(user.id, 30);
    await saveReminderSettings(user.id, { remindersEnabled: false, followUpDays: 7 });

    expect(await findFollowUpRecipients(new Date())).toEqual([]);
  });

  it("does not remind twice for the same round after APPLIED → INTERVIEW → APPLIED", async () => {
    const user = await createTestUser({ followUpDays: 7 });
    const id = await createApplied(user.id, 10);
    const now = new Date();
    const digest = await loadFollowUpDigest(user.id, now);
    await markFollowUpsSent(
      digest!.items.map((item) => item.reminderId),
      now,
    );

    await moveApplicationForUser(user.id, { id, toStatus: "INTERVIEW", toIndex: 0 });
    await moveApplicationForUser(user.id, { id, toStatus: "APPLIED", toIndex: 0 });

    expect(await db.reminder.count({ where: { applicationId: id, sentAt: null } })).toBe(0);
  });
});

describe("saveReminderSettings", () => {
  it("moves pending reminders to the new delay and leaves sent ones alone", async () => {
    const user = await createTestUser({ followUpDays: 7 });
    const sentId = await createApplied(user.id, 20, "Already reminded");
    const pendingId = await createApplied(user.id, 1, "Pending");
    const now = new Date();
    const digest = await loadFollowUpDigest(user.id, now);
    await markFollowUpsSent(
      digest!.items.map((item) => item.reminderId),
      now,
    );
    const sentBefore = await db.reminder.findFirstOrThrow({ where: { applicationId: sentId } });

    const result = await saveReminderSettings(user.id, {
      remindersEnabled: true,
      followUpDays: 14,
    });

    expect(result.ok).toBe(true);
    const pending = await db.reminder.findFirstOrThrow({ where: { applicationId: pendingId } });
    expect(pending.dueAt.toISOString().slice(0, 10)).toBe(isoDaysAgo(1 - 14));
    const sentAfter = await db.reminder.findFirstOrThrow({ where: { applicationId: sentId } });
    expect(sentAfter.dueAt).toEqual(sentBefore.dueAt);
  });
});
