import { describe, expect, it } from "vitest";
import { serverEnvSchema } from "./env";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  AUTH_SECRET: "a-real-random-secret-of-more-than-32-chars",
};

describe("serverEnvSchema", () => {
  it("refuses the .env.example AUTH_SECRET placeholder in production only", () => {
    const placeholder = "replace-me-with-a-random-string-of-at-least-32-chars";
    expect(
      serverEnvSchema.safeParse({ ...base, NODE_ENV: "production", AUTH_SECRET: placeholder })
        .success,
    ).toBe(false);
    expect(
      serverEnvSchema.safeParse({ ...base, NODE_ENV: "development", AUTH_SECRET: placeholder })
        .success,
    ).toBe(true);
  });

  it("refuses a short AUTH_SECRET everywhere", () => {
    expect(serverEnvSchema.safeParse({ ...base, AUTH_SECRET: "short" }).success).toBe(false);
  });

  it("refuses Inngest dev mode (no signature checks) on the production deployment", () => {
    const production = { ...base, NODE_ENV: "production", VERCEL_ENV: "production" };
    expect(serverEnvSchema.safeParse({ ...production, INNGEST_DEV: "1" }).success).toBe(false);
    expect(serverEnvSchema.safeParse(production).success).toBe(true);
    // `next start` on a laptop may use the local Inngest dev server.
    expect(
      serverEnvSchema.safeParse({ ...base, NODE_ENV: "production", INNGEST_DEV: "1" }).success,
    ).toBe(true);
  });
});
