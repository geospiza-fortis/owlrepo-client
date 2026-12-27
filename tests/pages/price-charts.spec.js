import { test, expect } from "@playwright/test";
import { stringify } from "devalue";
import { toMonths } from "../../src/lib/charts.ts";

const search = (date, p50, fields) => ({
  search_item: "Heartstopper",
  search_item_timestamp: date,
  search_results: 20,
  percent_complete: 1,
  p0: p50 * 0.8,
  p25: p50 * 0.9,
  p50,
  p75: p50 * 1.1,
  p100: p50 * 1.5,
  ...fields,
});

test("a box is typical of a month, with its real lowest and highest price", () => {
  const months = toMonths([
    search("2024-01-02T10:00:00", 100, { p0: 10 }),
    search("2024-01-04T10:00:00", 200),
    search("2024-01-31T10:00:00", 600, { p100: 5000 }),
    search("2024-05-06T10:00:00", 300),
  ]);
  expect(months).toHaveLength(2);
  expect(months[0]).toMatchObject({ p0: 10, p50: 200, p100: 5000 });
});

const month = (i) => new Date(Date.UTC(2020, i, 10)).toISOString().slice(0, 19);
const HISTORY = [
  // one a month, without half a year
  ...Array.from({ length: 70 }, (_, i) => i)
    .filter((i) => i < 60 || i > 65)
    .map((i) => search(month(i), 1e6 + (i % 5) * 1e5)),
  // several in the same month
  search("2025-10-15T00:00:00", 1.2e6),
  search("2025-10-17T00:00:00", 1.3e6),
  search("2025-10-19T00:00:00", 1.4e6, { p100: 9e6 }),
  // this one is hidden at first
  search("2025-09-20T00:00:00", 9e8),
];

async function openHistory(page, history = HISTORY) {
  // the page gets this instead of the data of the item
  await page.route("**/items/*/__data.json*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.nodes.findLast((node) => node?.data).data = JSON.parse(
      stringify({
        slug: "heartstopper",
        searchItemName: "Heartstopper",
        // newest first
        listings: history.toSorted((a, b) =>
          b.search_item_timestamp.localeCompare(a.search_item_timestamp),
        ),
      }),
    );
    await route.fulfill({ response, json });
  });
  await page.goto("/items", { waitUntil: "networkidle" });
  await page.locator("tbody a[href^='/items/']").first().click();
  return page.getByRole("img", { name: "Prices of Heartstopper over time" });
}
const drawn = (chart) =>
  expect(chart.locator(".cartesianlayer .trace").first()).toBeAttached();
const choose = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();
const prices = (chart) => chart.locator(".ytick").allTextContents();
const dates = (chart) => chart.locator(".xtick").allTextContents();

test.describe("The price history", () => {
  test("has periods, and breaks where nobody searched", async ({ page }) => {
    const chart = await openHistory(page);
    // the band and the median have two parts, and there is the latest price
    await expect(chart.locator(".scatterlayer .js-line")).toHaveCount(5);
    await expect(
      page.getByRole("button", { name: "1 year", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(chart.getByText("latest")).toBeVisible();
    await choose(page, "All");
    await expect.poll(() => dates(chart)).toContain("2022");
  });

  test("has the same scale for band and boxes", async ({ page }) => {
    const chart = await openHistory(page);
    await drawn(chart);
    const before = await prices(chart);
    await choose(page, "Box");
    await expect(chart.locator(".boxlayer path.box").first()).toBeAttached();
    expect(await prices(chart)).toEqual(before);
    await expect(page.getByText("Each box is typical of the")).toBeVisible();
  });

  test("hides unusual prices, and tells how many", async ({ page }) => {
    const chart = await openHistory(page);
    await drawn(chart);
    const before = await prices(chart);
    await expect(page.getByText("1 of 68 searches hidden")).toBeVisible();
    await page.getByLabel("Hide unusual prices").uncheck();
    await expect(page.getByText("searches hidden")).toHaveCount(0);
    await expect.poll(() => prices(chart)).not.toEqual(before);
  });

  test("never hides the latest price", async ({ page }) => {
    const latest = search("2025-10-21T00:00:00", 5e6);
    const chart = await openHistory(page, [...HISTORY, latest]);
    await expect(chart.getByText("5.0m")).toBeVisible();
    await expect(page.getByText("1 of 69 searches hidden")).toBeVisible();
  });

  test("shows values, and zooms with the mouse", async ({ page }) => {
    const chart = await openHistory(page);
    await drawn(chart);
    const before = await dates(chart);
    await chart.scrollIntoViewIfNeeded();
    const { x, y, width } = await chart.boundingBox();
    await page.mouse.move(x + width * 0.4, y + 150);
    await expect(chart.locator(".hoverlayer")).toContainText("median 1.");
    await page.mouse.down();
    await page.mouse.move(x + width * 0.7, y + 150, { steps: 4 });
    await page.mouse.up();
    await expect.poll(() => dates(chart)).not.toEqual(before);
  });

  test("loads the chart after one failure", async ({ page }) => {
    await page.route("**/cdn.plot.ly/**", (route) => route.abort(), {
      times: 1,
    });
    await drawn(await openHistory(page));
    await expect(page.getByText("could not be loaded")).toHaveCount(0);
  });

  test("tells if the chart could not be loaded", async ({ page }) => {
    let requests = 0;
    await page.route("**/cdn.plot.ly/**", (route) => {
      requests++;
      return route.abort();
    });
    const chart = await openHistory(page);
    const message = page.getByText("The chart could not be loaded.");
    // also in place of the box plot
    await expect(message).toHaveCount(2);
    await page.waitForTimeout(2000);
    expect(requests).toBe(2);
    // it tries again
    await page.unroute("**/cdn.plot.ly/**");
    await choose(page, "Box");
    await drawn(chart);
    await expect(message).toHaveCount(1);
  });
});

test.describe("On a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("a tap shows values, and they stay", async ({ page }) => {
    // not every browser says so in this test
    await page.addInitScript(() => {
      const ask = window.matchMedia.bind(window);
      window.matchMedia = (query) =>
        query === "(pointer: coarse)" ? ask("all") : ask(query);
    });
    const chart = await openHistory(page);
    await drawn(chart);
    await chart.scrollIntoViewIfNeeded();
    const values = chart.locator(".hoverlayer");
    let before = "";
    for (const x of [170, 90]) {
      await chart.tap({ position: { x, y: 150 } });
      // the mouse that the browser imitates comes later
      await page.waitForTimeout(500);
      const text = await values.textContent();
      expect(text).toContain("median 1.");
      expect(text).not.toBe(before);
      before = text;
    }

    const line = chart.locator(".legend .traces").first();
    await chart.locator(".legendtoggle").first().tap();
    await expect(line).toHaveCSS("opacity", "0.5");
  });
});

test("shared links of Explore keep their chart, also a histogram", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const sql =
    "SELECT 'a' AS name, 1 AS y, 1 AS lowerfence, 2 AS q1, 3 AS median, 4 AS q3, 5 AS upperfence UNION ALL SELECT 'b', 7, 1, 2, 3, 4, 5";
  for (const [type, mark] of [
    ["scatter", ".scatterlayer .points path"],
    ["line", ".scatterlayer .js-line"],
    ["bar", ".barlayer .point"],
    ["box", ".boxlayer path.box"],
    ["whisker", ".boxlayer path.box"],
    ["histogram", ".barlayer .point"],
  ]) {
    const x = type === "histogram" ? "y" : "name";
    const chart = { type, x, y: "y", color: null };
    const state = JSON.stringify({ v: 1, sql, chart });
    await page.goto("about:blank");
    await page.goto(`/explore#q=${Buffer.from(state).toString("base64")}`);
    await expect(page.locator(mark).first(), type).toBeAttached({
      timeout: 40_000,
    });
    await page.getByRole("button", { name: "Write your own query" }).click();
    await expect(page.getByLabel("Type")).toHaveValue(type);
    await expect(page.locator("main label", { hasText: /^\s*Y/ })).toHaveCount(
      type === "histogram" ? 0 : 1,
    );
  }
});

test("a histogram in Explore needs only one column", async ({ page }) => {
  test.setTimeout(120_000);
  const sql = "SELECT 1 AS price UNION ALL SELECT 2";
  const state = JSON.stringify({ v: 1, sql });
  await page.goto(`/explore#q=${Buffer.from(state).toString("base64")}`);
  const bars = page.locator(".barlayer .point");
  await expect(bars.first()).toBeAttached({ timeout: 40_000 });
  await page.getByRole("button", { name: "Write your own query" }).click();
  await page.getByLabel("Type").selectOption("histogram");
  await expect(page.getByLabel(/^\s*X/)).toHaveValue("price");
  await expect(page.getByText("count", { exact: true })).toBeVisible();

  const chart = { type: "histogram", x: "price" };
  const shared = JSON.stringify({ v: 1, sql, chart });
  await page.goto("about:blank");
  await page.goto(`/explore#q=${Buffer.from(shared).toString("base64")}`);
  await expect(bars.first()).toBeAttached({ timeout: 40_000 });
  await page.getByRole("button", { name: "Write your own query" }).click();
  await expect(page.getByLabel("Type")).toHaveValue("histogram");
});
