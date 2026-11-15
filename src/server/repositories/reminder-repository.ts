import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { DEMO_EMAIL } from "@/lib/demo";
import type { DbClient } from "./db-client";

/**
 * A reminder is due when it has not been sent, its date has passed, the application is still
 * waiting for an answer (APPLIED) and its owner wants reminders. The demo account is excluded:
 * its address is shared and not a real mailbox. Shared by the cron (who to email) and the
 * per-user job (what to put in the email), so both always agree.
 */
function dueReminderWhere(now: Date, userId?: string): Prisma.ReminderWhereInput {
  return {
    sentAt: null,
    dueAt: { lte: now },
    application: {
      ...(userId ? { userId } : {}),
      status: "APPLIED",
      user: { remindersEnabled: true, email: { not: DEMO_EMAIL } },
    },
  };
}

// ─── Scheduling (called inside the application write transactions) ──────────

export function deletePendingReminders(client: DbClient, applicationId: string) {
  return client.reminder.deleteMany({ where: { applicationId, sentAt: null } });
}

/** True if a reminder for this application was already emailed on or after `since`. */
export async function hasReminderSentSince(
  client: DbClient,
  applicationId: string,
  since: Date,
): Promise<boolean> {
  const count = await client.reminder.count({
    where: { applicationId, sentAt: { gte: since } },
  });
  return count > 0;
}

export function createReminder(client: DbClient, applicationId: string, dueAt: Date) {
  return client.reminder.create({ data: { applicationId, dueAt }, select: { id: true } });
}

/**
 * New delay for every pending reminder of a user, in one statement: dueAt is recomputed from
 * each application's own appliedAt in SQL, instead of loading and updating rows one by one.
 * Prisma's tagged template sends userId and days as bound parameters (no SQL injection).
 */
export function rescheduleUserReminders(client: DbClient, userId: string, days: number) {
  return client.$executeRaw`
    UPDATE "Reminder" AS r
    SET "dueAt" = a."appliedAt" + make_interval(days => ${days}::int)
    FROM "Application" AS a
    WHERE r."applicationId" = a."id"
      AND a."userId" = ${userId}
      AND a."appliedAt" IS NOT NULL
      AND r."sentAt" IS NULL`;
}

// ─── Reads for the UI ─────────────────────────────────────────────────────────

const upcomingSelect = {
  id: true,
  dueAt: true,
  application: {
    select: { id: true, jobTitle: true, appliedAt: true, company: { select: { name: true } } },
  },
} satisfies Prisma.ReminderSelect;

export type UpcomingReminder = Prisma.ReminderGetPayload<{ select: typeof upcomingSelect }>;

export function findPendingReminders(
  client: DbClient,
  userId: string,
  take: number,
): Promise<UpcomingReminder[]> {
  return client.reminder.findMany({
    where: { sentAt: null, application: { userId, status: "APPLIED" } },
    select: upcomingSelect,
    orderBy: { dueAt: "asc" },
    take,
  });
}

/** The latest reminder of one application (pending or sent), for the detail page. */
export function findLatestReminder(client: DbClient, userId: string, applicationId: string) {
  return client.reminder.findFirst({
    where: { applicationId, application: { userId } },
    select: { dueAt: true, sentAt: true },
    orderBy: { createdAt: "desc" },
  });
}

// ─── Reads and writes for the background jobs ─────────────────────────────────

export async function findUserIdsWithDueReminders(client: DbClient, now: Date): Promise<string[]> {
  const rows = await client.application.findMany({
    where: { reminders: { some: dueReminderWhere(now) } },
    select: { userId: true },
    distinct: ["userId"],
  });
  return rows.map((row) => row.userId);
}

export function findDueRemindersForUser(client: DbClient, userId: string, now: Date) {
  return client.reminder.findMany({
    where: dueReminderWhere(now, userId),
    select: {
      id: true,
      application: {
        select: { id: true, jobTitle: true, appliedAt: true, company: { select: { name: true } } },
      },
    },
    orderBy: { application: { appliedAt: "asc" } },
  });
}

/** `sentAt: null` in the filter makes it safe to run twice: a reminder is only stamped once. */
export async function markRemindersSent(
  client: DbClient,
  ids: readonly string[],
  sentAt: Date,
): Promise<number> {
  const { count } = await client.reminder.updateMany({
    where: { id: { in: [...ids] }, sentAt: null },
    data: { sentAt },
  });
  return count;
}
