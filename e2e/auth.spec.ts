import { expect, test } from "@playwright/test";
import { clearSession, PASSWORD, signUp } from "./helpers";

test("protected pages redirect to sign-in and come back after signing in", async ({ page }) => {
  // Create an account, then start again signed out.
  const email = await signUp(page);
  await clearSession(page);

  await page.goto("/dashboard/stats");
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/stats$/);
});

test("a wrong password shows a generic error", async ({ page }) => {
  const email = await signUp(page);
  await clearSession(page);

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(page.getByText("Invalid email or password.")).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in/);
});

test("signing up twice with the same email is refused", async ({ page }) => {
  const email = await signUp(page);
  await clearSession(page);

  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Copycat");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByText("An account with this email already exists.")).toBeVisible();
});

test("signing out ends the session", async ({ page }) => {
  await signUp(page);

  await page.getByRole("button", { name: /^Account menu for/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).not.toHaveURL(/\/dashboard/);

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in/);
});
