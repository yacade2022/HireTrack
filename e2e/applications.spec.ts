import { expect, test } from "@playwright/test";
import { addApplication, column, signUp } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signUp(page);
});

test("an application goes from the board to its detail page and is deleted", async ({ page }) => {
  await addApplication(page, { jobTitle: "Frontend Engineer", company: "Doctolib" });

  const card = column(page, "Wishlist").getByRole("link", { name: "Frontend Engineer" });
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.getByRole("heading", { name: "Frontend Engineer" })).toBeVisible();

  // Notes
  await page.getByLabel("Add a note").fill("Recruiter call on Monday");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("Recruiter call on Monday")).toBeVisible();

  // Delete, with confirmation
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const confirm = page.getByRole("alertdialog", { name: "Delete this application?" });
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  // Back to the board, without the card.
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Frontend Engineer")).toHaveCount(0);
});

test("a card moves to the next stage with the keyboard and stays there", async ({ page }) => {
  await addApplication(page, { jobTitle: "Platform Engineer", company: "Qonto" });

  // dnd-kit keyboard drag: Space picks up, ArrowRight moves one column, Space drops.
  // Each key waits for the board's screen-reader announcement (the live region holds the
  // latest one), so keys never arrive before dnd-kit is listening; this also tests them.
  const announcement = page.getByText(/^Platform Engineer at Qonto (is over|was dropped at)/);
  await page.getByRole("button", { name: "Move Platform Engineer at Qonto" }).focus();
  await page.keyboard.press("Space");
  await expect(announcement).toHaveText(/is over position 1 of 1 in Wishlist/);
  await page.keyboard.press("ArrowRight");
  await expect(announcement).toHaveText(/is over position 1 of 1 in Applied/);

  // The board updates optimistically; the server action's response means it was saved.
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" && !!response.request().headers()["next-action"],
  );
  await page.keyboard.press("Space");
  await expect(column(page, "Applied").getByText("Platform Engineer")).toBeVisible();

  // Persisted on the server, not only in the client state.
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await expect(column(page, "Applied").getByText("Platform Engineer")).toBeVisible();
  await expect(column(page, "Wishlist").getByText("Platform Engineer")).toHaveCount(0);
});

test("the form reports invalid input without closing", async ({ page }) => {
  await page.getByRole("button", { name: "New application" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New application" });
  await dialog.getByLabel("Job title").fill("Data Engineer");
  await dialog.getByLabel("Company").fill("Alan");
  await dialog.getByLabel("Salary min (yearly)").fill("80000");
  await dialog.getByLabel("Salary max (yearly)").fill("60000");
  await dialog.getByRole("button", { name: "Add application" }).click();

  await expect(dialog.getByText("Maximum must be greater than or equal to minimum.")).toBeVisible();
  await expect(dialog).toBeVisible();
});
