import * as Sentry from "@sentry/nextjs";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

/** The logger reads NODE_ENV at import: load a fresh copy per environment. */
async function loadLogger(nodeEnv: "production" | "development") {
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.resetModules();
  return import("./logger");
}

afterEach(() => {
  vi.mocked(Sentry.captureException).mockClear();
});

describe("logger in production", () => {
  it("writes one JSON object per line, errors serialized with their cause", async () => {
    const { logger } = await loadLogger("production");
    const stderr = vi.spyOn(console, "error").mockImplementation(() => {});
    const cause = new Error("connection refused");

    logger.error("API request failed", {
      path: "/api/v1/stats",
      err: new Error("query failed", { cause }),
    });

    expect(stderr).toHaveBeenCalledOnce();
    const line = JSON.parse(String(stderr.mock.calls[0]![0]));
    expect(line).toMatchObject({
      level: "error",
      msg: "API request failed",
      path: "/api/v1/stats",
      err: { name: "Error", message: "query failed", cause: { message: "connection refused" } },
    });
    expect(Date.parse(line.time)).not.toBeNaN();
  });

  it("sends errors to Sentry, but not warnings", async () => {
    const { logger } = await loadLogger("production");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("boom");

    logger.warn("slow query", { ms: 900 });
    logger.error("job failed", { err: error, jobId: "j1" });

    expect(Sentry.captureException).toHaveBeenCalledOnce();
    expect(Sentry.captureException).toHaveBeenCalledWith(error, {
      extra: { msg: "job failed", jobId: "j1" },
    });
  });

  it("drops debug entries and sends info to stdout", async () => {
    const { logger } = await loadLogger("production");
    const stdout = vi.spyOn(console, "log").mockImplementation(() => {});

    logger.debug("noise");
    logger.info("digest sent", { userId: "u1" });

    expect(stdout).toHaveBeenCalledOnce();
    expect(JSON.parse(String(stdout.mock.calls[0]![0]))).toMatchObject({ msg: "digest sent" });
  });
});

describe("logger in development", () => {
  it("prints a readable line instead of JSON", async () => {
    const { logger } = await loadLogger("development");
    const stdout = vi.spyOn(console, "log").mockImplementation(() => {});

    logger.debug("cache miss", { key: "k" });

    expect(stdout).toHaveBeenCalledWith("[debug] cache miss", { key: "k" });
  });
});
