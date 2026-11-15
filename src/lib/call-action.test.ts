import { describe, expect, it } from "vitest";
import { redirect } from "next/navigation";
import { callAction, NETWORK_ERROR_MESSAGE } from "./call-action";
import { fail, ok } from "./result";

describe("callAction", () => {
  it("passes the action's result through, success or expected failure", async () => {
    await expect(callAction(async () => ok({ id: "a" }))).resolves.toEqual(ok({ id: "a" }));
    const notFound = fail("NOT_FOUND", "Application not found.");
    await expect(callAction(async () => notFound)).resolves.toEqual(notFound);
  });

  it("turns a failed request (e.g. offline) into a typed error instead of rejecting", async () => {
    const result = await callAction(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(result).toEqual({
      ok: false,
      error: { code: "INTERNAL_ERROR", message: NETWORK_ERROR_MESSAGE },
    });
  });

  it("lets Next.js redirects through", async () => {
    await expect(
      callAction(async () => {
        redirect("/dashboard");
      }),
    ).rejects.toThrow("NEXT_REDIRECT");
  });
});
