import { test, expect } from "@playwright/test";

test.describe("Personal page", () => {
  test("renders heading and description", async ({ page }) => {
    await page.goto("/personal");
    await expect(page).toHaveTitle("OwlRepo | Personal");
    await expect(page.locator("h1")).toHaveText("Personal Statistics");
    await expect(page.getByText("personal history with OwlRepo")).toBeVisible();
  });

  test("shows upload history section", async ({ page }) => {
    await page.goto("/personal");
    await expect(page.getByText("Upload History")).toBeVisible({
      timeout: 30_000,
    });
  });

  test("does not link to the removed curation page", async ({ page }) => {
    for (const path of ["/personal", "/summary"]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      await expect(page.locator("a[href='/curate']")).toHaveCount(0);
    }
  });
});
