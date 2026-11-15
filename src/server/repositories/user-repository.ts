import "server-only";
import { db } from "@/lib/db";
import type { DbClient } from "./db-client";

/** Fields safe to expose to the UI. passwordHash is never part of it. */
const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  image: true,
} as const;

export type PublicUser = {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
};

export function findUserById(id: string): Promise<PublicUser | null> {
  return db.user.findUnique({ where: { id }, select: publicUserSelect });
}

export function findUserByEmail(email: string): Promise<PublicUser | null> {
  return db.user.findUnique({ where: { email }, select: publicUserSelect });
}

/** The only query that reads the password hash, used for credential checks. */
export function findUserCredentialsByEmail(
  email: string,
): Promise<(PublicUser & { passwordHash: string | null }) | null> {
  return db.user.findUnique({
    where: { email },
    select: { ...publicUserSelect, passwordHash: true },
  });
}

export function createUser(data: {
  name: string;
  email: string;
  passwordHash: string;
}): Promise<PublicUser> {
  return db.user.create({ data, select: publicUserSelect });
}

export async function findResumeText(userId: string): Promise<string | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { resumeText: true } });
  return user?.resumeText ?? null;
}

export async function updateResumeText(userId: string, resumeText: string | null): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { resumeText }, select: { id: true } });
}

export type ReminderPreferences = { remindersEnabled: boolean; followUpDays: number };

export async function findReminderPreferences(
  client: DbClient,
  userId: string,
): Promise<ReminderPreferences | null> {
  return client.user.findUnique({
    where: { id: userId },
    select: { remindersEnabled: true, followUpDays: true },
  });
}

export async function updateReminderPreferences(
  client: DbClient,
  userId: string,
  data: ReminderPreferences,
): Promise<void> {
  await client.user.update({ where: { id: userId }, data, select: { id: true } });
}

export function findUserContact(
  client: DbClient,
  userId: string,
): Promise<{ email: string; name: string | null } | null> {
  return client.user.findUnique({ where: { id: userId }, select: { email: true, name: true } });
}
