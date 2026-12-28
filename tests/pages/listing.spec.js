import { test, expect } from "@playwright/test";

let taskId;

test.beforeAll(async ({ request }) => {
  try {
    const res = await request.get("/api/v2/query/search_item_index");
    if (res.ok()) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        taskId = data[0].task_id;
      }
    }
  } catch {
    // will skip tests if no taskId
  }
});

test.describe("Listing page", () => {
  test("renders listing with valid task_id", async ({ page, request }) => {
    test.skip(!taskId, "No task_id available from staging API");

    // verify the data file actually exists before navigating
    const dataRes = await request.get(`/api/v2/data/${taskId}/slim.json`);
    test.skip(!dataRes.ok(), `slim.json not available for task_id ${taskId}`);

    await page.goto(`/listing/${taskId}`);
    await expect(page).toHaveTitle("Upload | OwlRepo");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h2").filter({ hasText: "Summary" })).toBeVisible(
      {
        timeout: 30_000,
      },
    );
    const rows = page.locator(".tabulator-row");
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);
  });

  test("shows how the prices are spread", async ({ page, request }) => {
    test.skip(!taskId, "No task_id available from staging API");

    const dataRes = await request.get(`/api/v2/data/${taskId}/slim.json`);
    test.skip(!dataRes.ok(), `slim.json not available for task_id ${taskId}`);

    await page.goto(`/listing/${taskId}`);
    const plots = page
      .locator(".js-plotly-plot")
      .or(page.getByText("All prices are the same."));
    await expect(plots.first()).toBeVisible({ timeout: 30_000 });
  });

  test("shows fallback for invalid task_id", async ({ page }) => {
    await page.route("**/api/v2/data/unknown/slim.json", (route) =>
      route.fulfill({ status: 404, json: { error: "not found" } }),
    );
    await page.goto("/listing/unknown");
    await expect(page.getByText("is not ready yet")).toBeVisible();
    await expect(page).toHaveTitle("Upload | OwlRepo");
    await expect(page.locator("h1")).toHaveCount(1);
    // The Summary heading is always rendered regardless of data state
    await expect(
      page.locator("h2").filter({ hasText: "Summary" }),
    ).toBeVisible();
    // With an invalid task_id, no tabulator rows should appear
    const rows = page.locator(".tabulator-row");
    await expect(rows).toHaveCount(0, { timeout: 10_000 });
  });
});

test.describe("Listing page with known results", () => {
  const entry = { id: "a", store_name: "b", bundle: 1, price: 5, quantity: 1 };
  const payload = [
    {
      screenshot: { name: "b.png", timestamp: "2024-01-04T13:55:00" },
      search: { item: "Sunburst", results: 2 },
      paginator: { current: 2, total: 2 },
      body: { entries: [{ ...entry, id: "last", price: 9 }] },
    },
    {
      // the first screenshot, in which nothing was found
      screenshot: { name: "c.png", timestamp: "2024-01-04T13:40:00" },
      search: { item: null, results: null },
      paginator: { current: null, total: null },
      body: { entries: [] },
    },
    {
      screenshot: { name: "a.png", timestamp: "2024-01-04T13:42:05" },
      search: { item: "Sunburst", results: 2 },
      paginator: { current: 1, total: 1 },
      body: { entries: [entry, { ...entry, price: 7 }] },
    },
  ];
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/v2/data/known/slim.json", (route) =>
      route.fulfill({ json: { payload } }),
    );
  });

  test("tells what the page shows and when it is from", async ({ page }) => {
    await page.goto("/listing/known");
    await expect(page.locator("h1")).toHaveText("Upload of 2024-01-04 13:40");
    await expect(page).toHaveTitle("Upload of 2024-01-04 13:40 | OwlRepo");
    await expect(page.getByText("around 2024-01-04 13:55.")).toBeVisible();
  });

  test("copies the results only when asked", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/listing/known");
    const read = () => page.evaluate(() => navigator.clipboard.readText());
    await page.evaluate(() => navigator.clipboard.writeText("before"));
    const button = page.getByRole("button", { name: "Copy to Clipboard" });
    await expect(button).toBeVisible();
    await expect(page.locator(".tabulator-row").last()).toBeVisible();
    expect(await read()).toBe("before");
    await button.click();
    await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
    const lines = (await read()).trim().split("\n");
    expect(lines).toHaveLength(4);
    expect(lines[1]).toContain("last");
  });

  test("tells if the results could not be copied", async ({ page }) => {
    await page.goto("/listing/known");
    await page.evaluate(() => (document.execCommand = () => false));
    await page.getByRole("button", { name: "Copy to Clipboard" }).click();
    await expect(
      page.getByRole("button", { name: "Could not copy" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Copied" })).toHaveCount(0);
  });

  test("does not scroll sideways on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/listing/known");
    await expect(page.locator(".js-plotly-plot").first()).toBeVisible();
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBe(clientWidth);
  });
});
