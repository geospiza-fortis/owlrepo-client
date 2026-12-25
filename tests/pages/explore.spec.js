import { test, expect } from "@playwright/test";

const rows = (page) => page.locator("table.table tbody tr");
const plots = (page) => page.locator(".js-plotly-plot");
const question = (page, name) =>
  page
    .getByRole("group", { name: "Questions" })
    .getByRole("link", { name, exact: true });

async function openEditor(page) {
  await page.goto("/explore", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Write your own query" }).click();
  await expect(page.locator(".cm-content")).toBeVisible();
  // the data for the first query
  await page.getByRole("button", { name: "Columns" }).click();
  await expect(page.locator(".schema-panel")).toContainText("listing", {
    timeout: 90_000,
  });
}

test.describe("Questions", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("start with the core scrolls, without the database", async ({
    page,
  }) => {
    const urls = [];
    page.on("request", (request) => urls.push(request.url()));
    await page.goto("/explore");
    await expect(page.locator("h1")).toHaveText("Explore");
    await expect(plots(page)).toHaveCount(6, { timeout: 30_000 });
    await expect(page.locator("h2").first()).toHaveText(/\d+(\.\d+)?[km]$/);
    // the first line, and all of them in a few screens
    await expect(page.locator(".js-line").first()).toBeInViewport();
    expect(await page.evaluate(() => document.body.scrollHeight)).toBeLessThan(
      1500,
    );
    expect(urls.filter((url) => /duckdb|api\/v2\/query/.test(url))).toEqual([]);
  });

  test("have an address, and work with the back button", async ({ page }) => {
    await page.goto("/explore", { waitUntil: "networkidle" });
    await question(page, "Latest scroll prices").click();
    await expect(page).toHaveURL("/explore?show=scroll-prices");
    await expect(rows(page)).toHaveCount(20, { timeout: 90_000 });
    await expect(plots(page).locator(".barlayer .point")).toHaveCount(20);
    await expect(rows(page).first().locator("a")).toHaveAttribute(
      "href",
      /^\/items\/./,
    );
    const table = page.locator(".table-responsive");
    for (const element of [table, page.locator("html")])
      expect(
        await element.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(0);

    await page.goBack();
    await expect(plots(page)).toHaveCount(6);
    await page.goForward();
    await expect(rows(page)).toHaveCount(20);
    await page.reload();
    await expect(question(page, "Latest scroll prices")).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(rows(page)).toHaveCount(20, { timeout: 90_000 });
  });

  // DuckDB only answers the queries that people write
  for (const [path, file] of [
    ["?show=uploads", /pages\/uploads/],
    [
      `#q=${Buffer.from(JSON.stringify({ v: 1, sql: "SELECT 1" })).toString("base64")}`,
      /duckdb.*\.wasm/,
    ],
  ])
    test(`load again after a failed download of ${file.source}`, async ({
      page,
      context,
    }) => {
      await context.route(file, (route) => route.abort());
      await page.goto(`/explore${path}`);
      const alert = page.getByRole("alert");
      await expect(alert).toContainText("could not be loaded", {
        timeout: 60_000,
      });
      await context.unroute(file);
      await alert.getByRole("button", { name: "Try again" }).click();
      await expect(rows(page).first()).toBeVisible({ timeout: 90_000 });
      await expect(alert).toHaveCount(0);
    });

  test("say which scrolls are worth uploading, instead of the old page", async ({
    page,
    request,
  }) => {
    const answer = await request.get("/recommendation", { maxRedirects: 0 });
    expect(answer.status()).toBe(302);
    const index = await request.get("/api/v2/query/search_item_index");
    const day = (item) => Date.parse(item.search_item_timestamp.slice(0, 10));
    const items = (await index.json()).filter(
      (item) => item.search_item && item.search_item_timestamp,
    );
    const newest = Math.max(...items.map(day));
    const expected = items
      .filter((item) => {
        const age = (newest - day(item)) / (24 * 3600_000);
        return (
          /scroll/i.test(item.search_item) &&
          age >= 28 &&
          age <= 365 &&
          item.search_results > 8 &&
          item.p25 > 350_000
        );
      })
      .sort((a, b) => b.p50 - a.p50 || (a.search_item < b.search_item ? -1 : 1))
      .map((item) => item.search_item)
      .slice(0, 20);
    await page.goto("/recommendation");
    await expect(page).toHaveURL("/explore?show=worth-uploading");
    await expect(question(page, "Worth uploading")).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(rows(page).locator("td:first-child")).toHaveText(expected, {
      timeout: 90_000,
    });
  });

  test("replace the page with charts", async ({ page, request }) => {
    const answer = await request.get("/charts", { maxRedirects: 0 });
    expect(answer.status()).toBe(302);
    // an old open tab asks for its data like this
    const data = await request.get("/charts/__data.json");
    expect(await data.json()).toMatchObject({ location: "/explore" });
    await page.goto("/charts");
    await expect(page).toHaveURL("/explore");
    await expect(plots(page)).toHaveCount(6, { timeout: 30_000 });
  });
});

test.describe("Explore page", () => {
  test("runs the example and shows results", async ({ page }) => {
    await openEditor(page);
    await page.getByRole("button", { name: /Run/ }).click();
    await expect(page).toHaveURL(/\/explore#q=/);
    await expect(rows(page).first()).toBeVisible({ timeout: 30_000 });
    await expect(question(page, "Core scrolls")).not.toHaveAttribute(
      "aria-current",
    );
  });

  test("shows dates and decimals as they are", async ({ page, context }) => {
    const sql = `SELECT DATE '2026-12-01' AS d,
      TIMESTAMP '2026-12-01 10:30:00' AS t,
      1.25::DECIMAL(18,2) AS n, max(search_item_timestamp) AS m,
      count(*) FILTER (WHERE search_item_timestamp > current_date - INTERVAL 30 DAY)
        AS c, now() AS w
      FROM listing`;
    const hash = Buffer.from(JSON.stringify({ v: 1, sql })).toString("base64");
    // the first query must already have the date functions, also if their first
    // download fails
    await context.route(/icu\.duckdb_extension/, (route) => route.abort(), {
      times: 1,
    });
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
    await openEditor(page);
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
    await openEditor(page);
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("SELECT items.percent_c");
    await expect(page.locator(".cm-tooltip-autocomplete")).toContainText(
      "percent_complete",
    );
  });

  test("shows error for invalid SQL", async ({ page }) => {
    await openEditor(page);
    const editor = page.locator(".cm-content");
    await editor.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("SELECT * FROM nonexistent_table");
    await page.getByRole("button", { name: /Run/ }).click();
    await expect(page.locator(".alert-danger")).toBeVisible({
      timeout: 10_000,
    });
  });

  test("the list of columns opens and closes", async ({ page }) => {
    await openEditor(page);
    await expect(page.locator(".schema-panel")).toBeVisible();
    await page.getByRole("button", { name: "Columns" }).click();
    await expect(page.locator(".schema-panel")).not.toBeVisible();
  });

  const names = [
    "Latest scroll prices",
    "Worth uploading",
    "Price history of one item",
    "Biggest price differences",
    "Uploads per month",
    "Most results in a search",
  ];

  for (const name of names) {
    test(`example: ${name}`, async ({ page }) => {
      await openEditor(page);
      // it also runs
      await page.getByRole("button", { name: "Examples" }).click();
      await page.getByRole("button", { name }).click();
      // Should show results table with rows
      await expect(page.locator("table.table tbody tr").first()).toBeVisible({
        timeout: 30_000,
      });
    });
  }
});
