import type { z } from "zod";
import { db } from "@/lib/db";
import { applicationInputSchema, type ApplicationInput } from "@/schemas/application";

let sequence = 0;

/** A user with a unique email. Integration tests create their own data, nothing is shared. */
export async function createTestUser(overrides: { email?: string; followUpDays?: number } = {}) {
  sequence += 1;
  return db.user.create({
    data: {
      name: `Test User ${sequence}`,
      email: overrides.email ?? `user-${sequence}-${Date.now()}@example.com`,
      ...(overrides.followUpDays ? { followUpDays: overrides.followUpDays } : {}),
    },
    select: { id: true, email: true },
  });
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DD" for `days` days before today (UTC). */
export function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);
}

/** A valid ApplicationInput: the schema fills in every default, tests override what matters. */
export function applicationInput(
  overrides: Partial<z.input<typeof applicationInputSchema>> = {},
): ApplicationInput {
  return applicationInputSchema.parse({
    jobTitle: "Backend Engineer",
    companyName: "Qonto",
    ...overrides,
  });
}

/** Unwraps a successful Result, failing the test with the error otherwise. */
export function expectOk<T>(result: { ok: true; data: T } | { ok: false; error: unknown }): T {
  if (!result.ok) throw new Error(`Expected ok, got ${JSON.stringify(result.error)}`);
  return result.data;
}

/** Error code of a failed Result (undefined when it succeeded). */
export function errorCode(result: { ok: true } | { ok: false; error: { code: string } }) {
  return result.ok ? undefined : result.error.code;
}
