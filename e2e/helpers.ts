import { expect, type Page } from "@playwright/test";

export const PASSWORD = "correct-horse-battery-1";

/** Every test signs up its own user: tests run in parallel and never share data. */
export function uniqueEmail(): string {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

export async function signUp(page: Page, email = uniqueEmail()): Promise<string> {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("E2E Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  // Generous: under `next dev`, the first request compiles the dashboard on the fly.
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 });
  return email;
}

export async function addApplication(
  page: Page,
  { jobTitle, company }: { jobTitle: string; company: string },
): Promise<void> {
  await page.getByRole("button", { name: "New application" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New application" });
  await dialog.getByLabel("Job title").fill(jobTitle);
  await dialog.getByLabel("Company").fill(company);
  await dialog.getByRole("button", { name: "Add application" }).click();
  await expect(dialog).toBeHidden();
}

/** The board column with this heading ("Wishlist", "Applied"…). */
export function column(page: Page, name: string) {
  return page.getByRole("region", { name: new RegExp(`^${name}\\b`) });
}

/**
 * Ends the session without the UI. The page is left first: in production builds, link
 * prefetches still in flight pass through the Auth.js middleware, which re-sets the (rolling)
 * session cookie and would silently sign the user back in.
 */
export async function clearSession(page: Page): Promise<void> {
  await page.goto("about:blank");
  await page.context().clearCookies();
}
