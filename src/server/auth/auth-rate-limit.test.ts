import { afterEach, describe, expect, it, vi } from "vitest";
import { CredentialsSignin } from "next-auth";
import { consumeRateLimit, formatRetryDelay } from "@/server/rate-limit";
import {
  assertSignInAllowed,
  checkSignUpAllowed,
  clientIp,
  SignInRateLimited,
} from "./auth-rate-limit";

vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// The in-memory limiter is used (no Upstash in unit tests); keys are unique per test.
let counter = 0;
const unique = (label: string) => `${label}-${Date.now()}-${(counter += 1)}`;
const headersFrom = (ip: string) => new Headers({ "x-forwarded-for": `${ip}, 10.0.0.1` });

afterEach(() => {
  vi.useRealTimers();
});

describe("consumeRateLimit (in-memory sliding window)", () => {
  it("allows up to the limit per key, then reports when to retry", async () => {
    const key = unique("email");
    for (let i = 0; i < 10; i += 1) {
      expect((await consumeRateLimit("signInEmail", key)).status).toBe("allowed");
    }
    const limited = await consumeRateLimit("signInEmail", key);
    expect(limited.status).toBe("limited");
    // Another key has its own budget.
    expect((await consumeRateLimit("signInEmail", unique("email"))).status).toBe("allowed");
  });

  it("frees the budget once the window has passed", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-15T10:00:00Z") });
    const key = unique("ip");
    for (let i = 0; i < 30; i += 1) await consumeRateLimit("signUpIp", key);
    expect((await consumeRateLimit("signUpIp", key)).status).toBe("limited");

    vi.setSystemTime(new Date("2026-11-15T11:00:01Z"));
    expect((await consumeRateLimit("signUpIp", key)).status).toBe("allowed");
  });
});

describe("assertSignInAllowed", () => {
  it("blocks the 11th attempt on one email, whatever the IP", async () => {
    const email = `${unique("victim")}@example.com`;
    for (let i = 0; i < 10; i += 1) {
      await expect(assertSignInAllowed(email, headersFrom(`203.0.113.${i}`))).resolves.toBe(
        undefined,
      );
    }
    const attempt = assertSignInAllowed(email, headersFrom("198.51.100.7"));
    await expect(attempt).rejects.toBeInstanceOf(SignInRateLimited);
    // Same family as a wrong password for Auth.js, with a code the UI can recognise.
    await expect(assertSignInAllowed(email, headersFrom("198.51.100.8"))).rejects.toSatisfy(
      (error) => error instanceof CredentialsSignin && error.code === "rate_limited",
    );
  });

  it("blocks one IP trying many different accounts (credential stuffing)", async () => {
    const ip = unique("ip");
    for (let i = 0; i < 100; i += 1) {
      await assertSignInAllowed(`${unique("user")}@example.com`, headersFrom(ip));
    }
    await expect(
      assertSignInAllowed(`${unique("user")}@example.com`, headersFrom(ip)),
    ).rejects.toBeInstanceOf(SignInRateLimited);
  });
});

describe("checkSignUpAllowed", () => {
  it("allows 30 sign-ups per IP per hour", async () => {
    const headers = headersFrom(unique("ip"));
    for (let i = 0; i < 30; i += 1) expect(await checkSignUpAllowed(headers)).toBeNull();
    expect(await checkSignUpAllowed(headers)).toMatch(/^Too many accounts created/);
  });
});

describe("clientIp", () => {
  it("prefers x-real-ip, then the first x-forwarded-for entry", () => {
    expect(clientIp(new Headers({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "5.6.7.8" }))).toBe(
      "1.2.3.4",
    );
    expect(clientIp(new Headers({ "x-forwarded-for": " 5.6.7.8 , 10.0.0.1" }))).toBe("5.6.7.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("formatRetryDelay", () => {
  it("rounds up to minutes, then hours", () => {
    const now = Date.parse("2026-11-15T10:00:00Z");
    expect(formatRetryDelay(new Date(now + 10_000), now)).toBe("1 minute");
    expect(formatRetryDelay(new Date(now + 14.5 * 60_000), now)).toBe("15 minutes");
    expect(formatRetryDelay(new Date(now + 90 * 60_000), now)).toBe("2 hours");
  });
});
