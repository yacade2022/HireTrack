import { afterAll, beforeEach } from "vitest";

// Runs in each test file before any app module is imported, so src/lib/env.ts sees these.
// (Vitest itself sets NODE_ENV=test.)
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.AUTH_SECRET ??= "integration-test-secret-0000000000000";

const { db } = await import("@/lib/db");

/** Every test starts from empty tables; one TRUNCATE is faster than deleting per table. */
beforeEach(async () => {
  await db.$executeRawUnsafe(
    'TRUNCATE "User", "Account", "Session", "VerificationToken", "Company", "Application", ' +
      '"StatusHistory", "Note", "AiAnalysis", "Reminder" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => {
  await db.$disconnect();
});
