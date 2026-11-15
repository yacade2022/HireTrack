import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import type * as EnvModule from "@/lib/env";
import type { AnalysisOutput } from "@/schemas/ai";
import { applicationInput, createTestUser, errorCode, expectOk } from "../../../test/factories";

// The environment decides whether AI is configured and which rate limiter is used: tests pin
// it (no real Upstash, no real key) whatever the developer's .env contains.
const testEnv = vi.hoisted(() => ({
  ANTHROPIC_API_KEY: "test-key" as string | undefined,
}));
vi.mock("@/lib/env", async (importOriginal) => {
  const original = await importOriginal<typeof EnvModule>();
  return {
    env: new Proxy(original.env, {
      get(target, key: string) {
        if (key === "ANTHROPIC_API_KEY") return testEnv.ANTHROPIC_API_KEY;
        if (key === "UPSTASH_REDIS_REST_URL" || key === "UPSTASH_REDIS_REST_TOKEN")
          return undefined;
        return target[key as keyof typeof target];
      },
    }),
  };
});

// Inngest: the event is captured instead of sent to a server.
const send = vi.hoisted(() => vi.fn());
vi.mock("@/inngest/client", () => ({
  inngest: { send },
  analysisRequested: { create: (data: unknown) => ({ name: "ai/analysis.requested", data }) },
}));

const {
  getLatestAnalysis,
  loadAnalysisJobInput,
  markAnalysisFailed,
  requestAnalysis,
  saveAnalysisResult,
} = await import("./ai-analysis-service");
const { AI_DAILY_LIMIT } = await import("@/server/rate-limit");
const { createApplicationForUser } = await import("./application-service");

const OUTPUT: AnalysisOutput = {
  skills: [{ name: "TypeScript", required: true, inResume: true }],
  matchScore: 82,
  strengths: ["Five years of TypeScript."],
  gaps: ["No Kubernetes: mention the Docker work."],
  coverLetter: "Dear hiring team,\n\nHello.",
};

async function readyApplication(
  options: { resume?: string | null; description?: string | null } = {},
) {
  const user = await createTestUser();
  await db.user.update({
    where: { id: user.id },
    data: { resumeText: options.resume === undefined ? "TypeScript developer" : options.resume },
  });
  const description =
    options.description === undefined ? "We need TypeScript." : options.description;
  const { id } = expectOk(
    await createApplicationForUser(user.id, applicationInput({ jobDescription: description })),
  );
  return { userId: user.id, applicationId: id };
}

beforeEach(() => {
  testEnv.ANTHROPIC_API_KEY = "test-key";
  send.mockReset();
  send.mockResolvedValue({ ids: ["event-id"] });
});

describe("requestAnalysis", () => {
  it("queues a PENDING analysis and sends the event with the ids", async () => {
    const { userId, applicationId } = await readyApplication();

    const view = expectOk(await requestAnalysis(userId, applicationId));
    expect(view.status).toBe("PENDING");
    expect(send).toHaveBeenCalledWith({
      name: "ai/analysis.requested",
      data: { analysisId: view.id, userId },
    });
    expect(expectOk(await getLatestAnalysis(userId, applicationId))).toMatchObject({
      status: "PENDING",
      id: view.id,
    });
  });

  it("explains every missing prerequisite instead of starting", async () => {
    const noDescription = await readyApplication({ description: null });
    const noResume = await readyApplication({ resume: null });
    const other = await createTestUser();

    expect(
      errorCode(await requestAnalysis(noDescription.userId, noDescription.applicationId)),
    ).toBe("VALIDATION_ERROR");
    expect(errorCode(await requestAnalysis(noResume.userId, noResume.applicationId))).toBe(
      "VALIDATION_ERROR",
    );
    expect(errorCode(await requestAnalysis(other.id, noResume.applicationId))).toBe("NOT_FOUND");

    testEnv.ANTHROPIC_API_KEY = undefined;
    const ready = await readyApplication();
    expect(errorCode(await requestAnalysis(ready.userId, ready.applicationId))).toBe(
      "SERVICE_UNAVAILABLE",
    );
    expect(send).not.toHaveBeenCalled();
    expect(await db.aiAnalysis.count()).toBe(0);
  });

  it("refuses a second run while one is in progress, but not after a stale one", async () => {
    const { userId, applicationId } = await readyApplication();
    const first = expectOk(await requestAnalysis(userId, applicationId));
    expect(errorCode(await requestAnalysis(userId, applicationId))).toBe("CONFLICT");

    // A job that never reported back (older than the timeout) is shown as failed and no
    // longer blocks a new request.
    await db.aiAnalysis.update({
      where: { id: first.id },
      data: { createdAt: new Date(Date.now() - 20 * 60 * 1000) },
    });
    expect(expectOk(await getLatestAnalysis(userId, applicationId))).toMatchObject({
      status: "FAILED",
    });
    expectOk(await requestAnalysis(userId, applicationId));
  });

  it("closes the row when the event cannot be sent, so no spinner is left forever", async () => {
    const { userId, applicationId } = await readyApplication();
    send.mockRejectedValueOnce(new Error("Inngest unreachable"));

    expect(errorCode(await requestAnalysis(userId, applicationId))).toBe("SERVICE_UNAVAILABLE");
    expect(expectOk(await getLatestAnalysis(userId, applicationId))).toMatchObject({
      status: "FAILED",
    });
  });

  it(`allows ${AI_DAILY_LIMIT} analyses per user per day, then rate limits`, async () => {
    const { userId, applicationId } = await readyApplication();
    for (let i = 0; i < AI_DAILY_LIMIT; i += 1) {
      const view = expectOk(await requestAnalysis(userId, applicationId));
      await markAnalysisFailed(view.id, "test"); // finish it, so the next one is not a CONFLICT
    }
    const limited = await requestAnalysis(userId, applicationId);
    expect(errorCode(limited)).toBe("RATE_LIMITED");
    expect(limited.ok ? "" : limited.error.message).toMatch(/Try again in \d+ hours?/);

    // The quota is per user.
    const someoneElse = await readyApplication();
    expectOk(await requestAnalysis(someoneElse.userId, someoneElse.applicationId));
  });
});

describe("background job helpers", () => {
  it("loads the prompt input only for the analysis owner, and only while PENDING", async () => {
    const { userId, applicationId } = await readyApplication();
    const { id } = expectOk(await requestAnalysis(userId, applicationId));
    const stranger = await createTestUser();

    expect(await loadAnalysisJobInput(stranger.id, id)).toMatchObject({ status: "skip" });
    expect(await loadAnalysisJobInput(userId, id)).toMatchObject({
      status: "ready",
      input: { jobDescription: "We need TypeScript.", resumeText: "TypeScript developer" },
    });

    expect(await saveAnalysisResult(id, OUTPUT)).toBe(true);
    // Duplicate delivery or a late failure handler cannot overwrite a final result.
    expect(await loadAnalysisJobInput(userId, id)).toMatchObject({ status: "skip" });
    expect(await markAnalysisFailed(id, "late failure")).toBe(false);
    expect(await saveAnalysisResult(id, { ...OUTPUT, matchScore: 1 })).toBe(false);

    expect(expectOk(await getLatestAnalysis(userId, applicationId))).toMatchObject({
      status: "DONE",
      matchScore: 82,
      skills: OUTPUT.skills,
      coverLetter: OUTPUT.coverLetter,
    });
  });

  it("reports a resume removed after the request as an invalid input", async () => {
    const { userId, applicationId } = await readyApplication();
    const { id } = expectOk(await requestAnalysis(userId, applicationId));
    await db.user.update({ where: { id: userId }, data: { resumeText: null } });

    expect(await loadAnalysisJobInput(userId, id)).toEqual({
      status: "invalid",
      message: "Your resume is empty.",
    });
  });

  it("degrades a malformed stored result to FAILED instead of crashing the page", async () => {
    const { userId, applicationId } = await readyApplication();
    const { id } = expectOk(await requestAnalysis(userId, applicationId));
    await db.aiAnalysis.update({
      where: { id },
      data: { status: "DONE", skills: { not: "an array" }, matchScore: 50, coverLetter: "x" },
    });

    expect(expectOk(await getLatestAnalysis(userId, applicationId))).toMatchObject({
      status: "FAILED",
    });
  });
});
