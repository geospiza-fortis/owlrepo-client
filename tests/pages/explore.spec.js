import { test, expect } from "@playwright/test";

// Helper: wait for DuckDB to finish loading
async function waitForReady(page) {
  await expect(page.getByRole("button", { name: /Run/ })).toBeEnabled({
    timeout: 90_000,
  });
}

test.describe("Explore page", () => {
  test("renders heading and initializes DuckDB", async ({ page }) => {
    await page.goto("/explore");
    await expect(page.locator("h1")).toHaveText("SQL Explorer");
    await waitForReady(page);
  });

  test("runs default query and shows results", async ({ page }) => {
    await page.goto("/explore");
    await waitForReady(page);
    await page.getByRole("button", { name: /Run/ }).click();
    await expect(page.locator("table.table tbody tr").first()).toBeVisible({
      timeout: 30_000,
    });
  });

  test("shows dates and decimals as they are", async ({ page }) => {
    const sql = `SELECT DATE '2026-12-01' AS d,
      TIMESTAMP '2026-12-01 10:30:00' AS t,
      1.25::DECIMAL(18,2) AS n, max(search_item_timestamp) AS m,
      count(*) FILTER (WHERE search_item_timestamp > current_date - INTERVAL 30 DAY)
        AS c, now() AS w
      FROM listing`;
    const hash = Buffer.from(JSON.stringify({ v: 1, sql })).toString("base64");
    // the first query must already have the date functions
    await page.goto(`/explore#q=${hash}`);
    const cells = page.locator("table.table tbody td");
    await expect(cells.first()).toHaveText("2026-12-01", { timeout: 90_000 });
    await expect(cells.nth(1)).toHaveText("2026-12-01 10:30:00");
    await expect(cells.nth(2)).toHaveText("1.25");
    await expect(cells.nth(3)).toHaveText(/^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d$/);
    await expect(cells.nth(4)).toHaveText(/^\d+$/);
    await expect(cells.nth(5)).toHaveText(/^20\d\d-/);
  });

  test("shares queries with any characters", async ({ page }) => {
    await page.goto("/explore");
    await waitForReady(page);
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText("SELECT 'é → 日本' AS text");
    await page.getByRole("button", { name: /Run/ }).click();
    const cell = page.locator("table.table tbody td").first();
    await expect(cell).toHaveText("é → 日本");
    await page.reload();
    await expect(cell).toHaveText("é → 日本", { timeout: 90_000 });
  });

  test("completes column names", async ({ page }) => {
    await page.goto("/explore");
    await waitForReady(page);
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("SELECT items.percent_c");
    await expect(page.locator(".cm-tooltip-autocomplete")).toContainText(
      "percent_complete",
    );
  });

  test("shows error for invalid SQL", async ({ page }) => {
    await page.goto("/explore");
    await waitForReady(page);
    const editor = page.locator(".cm-content");
    await editor.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("SELECT * FROM nonexistent_table");
    await page.getByRole("button", { name: /Run/ }).click();
    await expect(page.locator(".alert-danger")).toBeVisible({
      timeout: 10_000,
    });
  });

  test("schema panel toggles", async ({ page }) => {
    await page.goto("/explore");
    await waitForReady(page);
    await page.getByRole("button", { name: /Show Schema/ }).click();
    await expect(page.locator(".schema-panel")).toBeVisible();
    await page.getByRole("button", { name: /Hide Schema/ }).click();
    await expect(page.locator(".schema-panel")).not.toBeVisible();
  });

  const templateNames = [
    "Current Scroll Prices",
    "INT Overall 60% Price History",
    "Volatile Items (High Price Spread)",
    "Most Frequent Uploaders",
    "Uploads Over Time",
    "Price vs Volume (CTE)",
    "Latest Upload per Item (Window)",
    "INT Overall 60% ECDF Mixture (Whisker)",
  ];

  for (const name of templateNames) {
    test(`template: ${name}`, async ({ page }) => {
      await page.goto("/explore");
      await waitForReady(page);
      // Open templates dropdown and select
      await page.getByRole("button", { name: "Templates" }).click();
      await page.getByRole("button", { name }).click();
      // Run the query
      await page.getByRole("button", { name: /Run/ }).click();
      // Should show results table with rows
      await expect(page.locator("table.table tbody tr").first()).toBeVisible({
        timeout: 30_000,
      });
    });
  }
});
