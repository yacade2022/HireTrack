import "server-only";
import type { ApplicationStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { DEMO_EMAIL } from "@/lib/demo";
import { fail, ok, type Result } from "@/lib/result";
import type { ReminderSettings } from "@/schemas/reminders";
import type { DbClient } from "@/server/repositories/db-client";
import {
  createReminder,
  deletePendingReminders,
  findDueRemindersForUser,
  findLatestReminder,
  findPendingReminders,
  findUserIdsWithDueReminders,
  hasReminderSentSince,
  markRemindersSent,
  rescheduleUserReminders,
  type UpcomingReminder,
} from "@/server/repositories/reminder-repository";
import {
  findReminderPreferences,
  findUserContact,
  updateReminderPreferences,
  type ReminderPreferences,
} from "@/server/repositories/user-repository";

/*
 * Follow-up reminders. Rule: an application that has been in APPLIED for `followUpDays` days
 * (counted from appliedAt) gets one reminder. Reminder rows are scheduled eagerly, at the
 * moment the application changes, so the daily job only has to read due rows from an index
 * instead of re-deriving "who is late" from every application of every user.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const USER_NOT_FOUND = "User not found.";

export function followUpDueAt(appliedAt: Date, days: number): Date {
  return new Date(appliedAt.getTime() + days * DAY_MS);
}

/**
 * Brings the reminder of one application in line with its state. Called by every write that
 * changes `status` or `appliedAt`, inside that write's transaction, so the application and its
 * reminder can never disagree. Keeps at most one pending reminder per application.
 */
export async function syncFollowUpReminder(
  tx: DbClient,
  userId: string,
  application: { id: string; status: ApplicationStatus; appliedAt: Date | null },
): Promise<void> {
  await deletePendingReminders(tx, application.id);
  if (application.status !== "APPLIED" || !application.appliedAt) return;

  // Moving a card APPLIED → INTERVIEW → APPLIED must not remind the user a second time
  // about the same application round.
  if (await hasReminderSentSince(tx, application.id, application.appliedAt)) return;

  const preferences = await findReminderPreferences(tx, userId);
  const days = preferences?.followUpDays ?? 7;
  // A backdated appliedAt can give a date in the past: the next daily run picks it up.
  await createReminder(tx, application.id, followUpDueAt(application.appliedAt, days));
}

// ─── Settings page ────────────────────────────────────────────────────────────

export async function getReminderSettings(userId: string): Promise<ReminderPreferences> {
  return (await findReminderPreferences(db, userId)) ?? { remindersEnabled: true, followUpDays: 7 };
}

/** Changing the delay moves every pending reminder; already-sent ones are history. */
export function saveReminderSettings(userId: string, input: ReminderSettings): Promise<Result> {
  return db.$transaction(async (tx) => {
    const current = await findReminderPreferences(tx, userId);
    if (!current) return fail("NOT_FOUND", USER_NOT_FOUND);

    await updateReminderPreferences(tx, userId, input);
    if (input.followUpDays !== current.followUpDays) {
      await rescheduleUserReminders(tx, userId, input.followUpDays);
    }
    return ok();
  });
}

export function listUpcomingFollowUps(userId: string, take = 10): Promise<UpcomingReminder[]> {
  return findPendingReminders(db, userId, take);
}

export function getApplicationFollowUp(userId: string, applicationId: string) {
  return findLatestReminder(db, userId, applicationId);
}

/** Reminder emails are never sent to the shared demo account. */
export function canReceiveReminders(email: string): boolean {
  return email !== DEMO_EMAIL;
}

// ─── Background jobs ──────────────────────────────────────────────────────────

export function findFollowUpRecipients(now: Date): Promise<string[]> {
  return findUserIdsWithDueReminders(db, now);
}

/**
 * Everything one digest email needs, as plain JSON (Inngest stores step results as JSON,
 * so dates travel as ISO strings). Null when there is nothing to send any more.
 */
export type FollowUpDigest = {
  to: string;
  name: string | null;
  items: Array<{
    reminderId: string;
    applicationId: string;
    jobTitle: string;
    companyName: string;
    appliedAt: string;
  }>;
};

export async function loadFollowUpDigest(
  userId: string,
  now: Date,
): Promise<FollowUpDigest | null> {
  const [contact, due] = await Promise.all([
    findUserContact(db, userId),
    findDueRemindersForUser(db, userId, now),
  ]);
  if (!contact || due.length === 0) return null;

  return {
    to: contact.email,
    name: contact.name,
    items: due.flatMap(({ id, application }) =>
      application.appliedAt
        ? [
            {
              reminderId: id,
              applicationId: application.id,
              jobTitle: application.jobTitle,
              companyName: application.company.name,
              appliedAt: application.appliedAt.toISOString(),
            },
          ]
        : [],
    ),
  };
}

export function markFollowUpsSent(reminderIds: readonly string[], now: Date): Promise<number> {
  return markRemindersSent(db, reminderIds, now);
}
