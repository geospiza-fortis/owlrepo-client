import { test, expect } from "@playwright/test";

test.describe("About page", () => {
  test("renders heading", async ({ page }) => {
    await page.goto("/about");
    await expect(page.locator("h1")).toHaveText("About");
  });

  test("renders plotly chart", async ({ page }) => {
    await page.goto("/about");
    const plot = page.locator(".js-plotly-plot");
    await expect(plot.first()).toBeVisible({ timeout: 30_000 });
  });

  test("has the links to the forum and the desktop client", async ({
    page,
  }) => {
    await page.goto("/about");
    await expect(page.locator("main ul").first().locator("li")).toHaveText([
      /^Forum thread/,
      /^Desktop client for Windows/,
    ]);
  });
});
