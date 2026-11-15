import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addApplication, clearSession, column, signUp } from "./helpers";

/*
 * Edge cases that once broke the UI: network failures during server actions, unbroken long
 * text, locale-formatted numbers and stale pagination links.
 */

/** Server actions are POSTs to the current page carrying a Next-Action header. */
async function failServerActions(page: Page): Promise<void> {
  await page.route("**/*", (route) =>
    route.request().method() === "POST" && route.request().headers()["next-action"]
      ? route.abort("internetdisconnected")
      : route.continue(),
  );
}

async function hasNoHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  );
}

test.describe("signed in", () => {
  test.beforeEach(async ({ page }) => {
    await signUp(page);
  });

  test("a Kanban move that cannot reach the server is rolled back with a message", async ({
    page,
  }) => {
    await addApplication(page, { jobTitle: "SRE", company: "Mistral" });
    await failServerActions(page);

    const announcement = page.getByText(/^SRE at Mistral (is over|was dropped at)/);
    await page.getByRole("button", { name: "Move SRE at Mistral" }).focus();
    await page.keyboard.press("Space");
    await expect(announcement).toHaveText(/in Wishlist/);
    await page.keyboard.press("ArrowRight");
    await expect(announcement).toHaveText(/in Applied/);
    await page.keyboard.press("Space");

    // No error page: a toast explains, and the card goes back where it was.
    await expect(page.getByText(/Could not move the application: Could not reach/)).toBeVisible();
    await expect(column(page, "Wishlist").getByText("SRE")).toBeVisible();
    await expect(column(page, "Applied").getByText("SRE")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Board" })).toBeVisible();
  });

  test("a form submitted while offline keeps the input and shows an error", async ({ page }) => {
    await failServerActions(page);
    await page.getByRole("button", { name: "New application" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New application" });
    await dialog.getByLabel("Job title").fill("Mobile Developer");
    await dialog.getByLabel("Company").fill("BlaBlaCar");
    await dialog.getByRole("button", { name: "Add application" }).click();

    await expect(dialog.getByText(/Could not reach the server/)).toBeVisible();
    await expect(dialog.getByLabel("Job title")).toHaveValue("Mobile Developer");
    await expect(dialog.getByRole("button", { name: "Add application" })).toBeEnabled();
  });

  test("very long unbroken text wraps instead of overflowing", async ({ page }) => {
    const longTitle = "Engineer".repeat(20); // 160 characters, no space: the maximum allowed
    const longCompany = "C".repeat(120);
    await addApplication(page, { jobTitle: longTitle, company: longCompany });

    // Board card: its content stays inside the card.
    const card = column(page, "Wishlist").getByRole("listitem").first();
    await expect(card).toBeVisible();
    const cardOverflows = await card.evaluate((element) => {
      const box = element.firstElementChild as HTMLElement;
      return box.scrollWidth > box.clientWidth + 1;
    });
    expect(cardOverflows).toBe(false);

    // Detail page, desktop and phone widths, with a long URL in a note.
    await card.getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(longTitle);
    await page.getByLabel("Add a note").fill(`https://example.com/${"x".repeat(300)}`);
    await page.getByRole("button", { name: "Add note" }).click();
    await expect(page.getByText(/https:\/\/example\.com\/x+/)).toBeVisible();
    expect(await hasNoHorizontalScroll(page)).toBe(true);
    await page.setViewportSize({ width: 375, height: 800 });
    expect(await hasNoHorizontalScroll(page)).toBe(true);
  });

  test("salaries typed with thousands separators are read correctly", async ({ page }) => {
    await page.getByRole("button", { name: "New application" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New application" });
    await dialog.getByLabel("Job title").fill("Tech Lead");
    await dialog.getByLabel("Company").fill("Personio");
    await dialog.getByLabel("Salary min (yearly)").fill("60.000");
    await dialog.getByLabel("Salary max (yearly)").fill("75 000");
    await dialog.getByRole("button", { name: "Add application" }).click();
    await expect(dialog).toBeHidden();

    await expect(column(page, "Wishlist").getByText("€60K – €75K")).toBeVisible();

    // An ambiguous decimal is refused rather than guessed.
    await page.getByRole("button", { name: "New application" }).first().click();
    await dialog.getByLabel("Job title").fill("Other");
    await dialog.getByLabel("Company").fill("Personio");
    await dialog.getByLabel("Salary min (yearly)").fill("50,5");
    await dialog.getByRole("button", { name: "Add application" }).click();
    await expect(dialog.getByText("Enter a number.")).toBeVisible();
  });

  test("a page number past the end redirects to the last page", async ({ page }) => {
    await addApplication(page, { jobTitle: "Only one", company: "Swile" });

    await page.goto("/dashboard/applications?pageSize=1&page=5&sort=title-asc");
    await expect(page).toHaveURL(/\/dashboard\/applications\?pageSize=1&sort=title-asc$/);
    await expect(page.getByRole("link", { name: "Only one" })).toBeVisible();
    await expect(page.getByText("No applications yet")).toHaveCount(0);
  });

  test("an empty board and list show their empty states", async ({ page }) => {
    await expect(page.getByText("Your board is empty")).toBeVisible();
    await page.goto("/dashboard/applications");
    await expect(page.getByText("No applications yet")).toBeVisible();
    await page.goto("/dashboard/applications?q=nothing-matches");
    await expect(page.getByText("No matching applications")).toBeVisible();
    await page.goto("/dashboard/stats");
    await expect(page.getByRole("heading", { name: "Statistics" })).toBeVisible();
  });

  test("an unknown or malformed application id shows the not-found page", async ({ page }) => {
    // The HTTP status stays 200: the route's loading.tsx starts streaming before the page
    // calls notFound(). What matters is the UI (and the noindex Next.js adds to it).
    for (const id of ["not-an-id", "cmzyx987wvu654tsr321qpo0"]) {
      await page.goto(`/dashboard/applications/${id}`);
      await expect(page.getByText("Application not found")).toBeVisible();
      await expect(page.getByRole("link", { name: "Back to applications" })).toBeVisible();
    }
  });
});

test("the demo button signs in to the seeded account", async ({ page }) => {
  await clearSession(page);
  await page.goto("/sign-in");
  const demo = page.getByRole("button", { name: "Try the demo" });
  // CI runs with DEMO_ENABLED=false (no seeded data); the button is then not rendered.
  test.skip((await demo.count()) === 0, "Demo sign-in is disabled");

  await demo.click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 });
  await expect(page.getByRole("button", { name: /^Move / }).first()).toBeVisible();
});
