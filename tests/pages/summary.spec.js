import { test, expect } from "@playwright/test";

test.describe("Summary page", () => {
  test("renders heading and intro text", async ({ page }) => {
    await page.goto("/summary");
    await expect(page).toHaveTitle("OwlRepo | Summary");
    await expect(page.locator("h1")).toHaveText("Summary");
    await expect(page.getByText("most recent upload")).toBeVisible();
  });

  test("renders tabulator rows with data", async ({ page }) => {
    await page.goto("/summary");
    const rows = page.locator(".tabulator-row");
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);
  });

  test("shows last updated text", async ({ page }) => {
    await page.goto("/summary");
    await expect(page.getByText(/last (updated|modified)/i)).toBeVisible({
      timeout: 30_000,
    });
  });

  test("renders upload activity section with heatmap", async ({ page }) => {
    await page.goto("/summary");
    await expect(page.getByText("Upload Activity")).toBeVisible({
      timeout: 30_000,
    });
  });

  test("copies all items with the keyboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto("/summary");
    await expect(page.locator(".tabulator-row").first()).toBeVisible();
    await page.evaluate(() => navigator.clipboard.writeText("before"));
    await page.locator(".tabulator-tableHolder").focus();
    await page.keyboard.press("Control+c");
    const lines = () =>
      page.evaluate(async () => {
        const text = await navigator.clipboard.readText();
        return text.trim().split("\n").length;
      });
    await expect.poll(lines).toBeGreaterThan(100);
    expect(errors).toEqual([]);
  });

  test("renders plotly box plots", async ({ page }) => {
    await page.goto("/summary");
    const plots = page.locator(".js-plotly-plot");
    await expect(plots.first()).toBeVisible({ timeout: 30_000 });
    const count = await plots.count();
    expect(count).toBeGreaterThanOrEqual(1);
  });
});

for (const path of ["/summary", "/recommendation"]) {
  test(`${path} shows when the data was really updated`, async ({ page }) => {
    await page.goto(path);
    const text = page.getByText(/Last updated/);
    await expect(text).toBeVisible({ timeout: 30_000 });
    await expect(text).toContainText(/20[2-9]\d/);
    await expect(text).not.toContainText("1970");
  });
}
