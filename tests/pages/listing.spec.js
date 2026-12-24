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
    await expect(page).toHaveTitle(/^OwlRepo \| Upload/);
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

  test("renders plotly box plots for listing", async ({ page, request }) => {
    test.skip(!taskId, "No task_id available from staging API");

    const dataRes = await request.get(`/api/v2/data/${taskId}/slim.json`);
    test.skip(!dataRes.ok(), `slim.json not available for task_id ${taskId}`);

    await page.goto(`/listing/${taskId}`);
    const plots = page.locator(".js-plotly-plot");
    await expect(plots.first()).toBeVisible({ timeout: 30_000 });
  });

  test("shows fallback for invalid task_id", async ({ page }) => {
    await page.goto("/listing/invalid-task-id-12345");
    await expect(page).toHaveTitle(/^OwlRepo \| Upload/);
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
      screenshot: { name: "a.png", timestamp: "2024-01-04T13:42:05" },
      search: { item: "Sunburst", results: 2 },
      paginator: { current: 1, total: 1 },
      body: { entries: [entry, { ...entry, price: 7 }] },
    },
  ];
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.copies = 0;
      document.execCommand = () => window.copies++;
    });
    await page.route("**/api/v2/data/known/slim.json", (route) =>
      route.fulfill({ json: { payload } }),
    );
  });

  test("tells what the page shows and when it is from", async ({ page }) => {
    await page.goto("/listing/known");
    await expect(page.locator("h1")).toHaveText("Upload of 2024-01-04 13:42");
    await expect(page).toHaveTitle("OwlRepo | Upload of 2024-01-04 13:42");
    await expect(page.getByText("around 2024-01-04 13:42.")).toBeVisible();
  });

  test("copies the results only when asked", async ({ page }) => {
    await page.goto("/listing/known");
    const button = page.getByRole("button", { name: "Copy to Clipboard" });
    await expect(button).toBeVisible();
    await expect(page.locator(".tabulator-row").last()).toBeVisible();
    expect(await page.evaluate(() => window.copies)).toBe(0);
    await button.click();
    await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => window.copies)).toBe(1);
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
