import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { registerUser, verifyCredentials } from "./auth-service";

const signUp = {
  name: "Ada",
  email: "ada@example.com",
  password: "correct-horse-battery-1",
  confirmPassword: "correct-horse-battery-1",
};

describe("auth-service", () => {
  it("stores a hash, never the password", async () => {
    const result = await registerUser(signUp);

    expect(result.ok).toBe(true);
    const user = await db.user.findUniqueOrThrow({ where: { email: signUp.email } });
    expect(user.passwordHash).toBeTruthy();
    expect(user.passwordHash).not.toContain(signUp.password);
  });

  it("refuses a second account with the same email, even under concurrency", async () => {
    const results = await Promise.all([registerUser(signUp), registerUser(signUp)]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "CONFLICT" }),
    });
  });

  it("verifies credentials without revealing which part was wrong", async () => {
    await registerUser(signUp);

    expect(
      await verifyCredentials({ email: signUp.email, password: signUp.password }),
    ).toMatchObject({ email: signUp.email });
    expect(await verifyCredentials({ email: signUp.email, password: "wrong" })).toBeNull();
    expect(await verifyCredentials({ email: "nobody@example.com", password: "x" })).toBeNull();
  });

  it("never exposes the password hash", async () => {
    await registerUser(signUp);
    const user = await verifyCredentials({ email: signUp.email, password: signUp.password });

    expect(user).not.toHaveProperty("passwordHash");
  });
});
