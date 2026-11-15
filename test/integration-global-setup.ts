import { execSync } from "node:child_process";

/**
 * Runs once before the integration suite: points the app at TEST_DATABASE_URL and applies
 * the migrations to it. The tests empty every table between cases, so a guard refuses any
 * database whose name does not contain "test": a misconfigured URL can never wipe real data.
 */
export default function setup(): void {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is not set. Point it at a disposable PostgreSQL database, e.g. " +
        "postgresql://hiretrack:hiretrack@localhost:5432/hiretrack_test",
    );
  }
  const databaseName = new URL(url).pathname.slice(1);
  if (!databaseName.includes("test")) {
    throw new Error(
      `Refusing to run integration tests on "${databaseName}" (name must contain "test").`,
    );
  }

  process.env.DATABASE_URL = url;
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    // DIRECT_URL too: prisma.config.ts prefers it, and it may be set in .env for a real database.
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  });
}
