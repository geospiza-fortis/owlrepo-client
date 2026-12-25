import { test, expect } from "@playwright/test";
import { roundBins } from "../../src/lib/chart/histogram.ts";
import { priceEnd, splitRuns, toBoxes } from "../../src/lib/chart/history.ts";

const DAY = 24 * 3600 * 1000;
const at = (date) => new Date(date).getTime();
const search = (date, p50, fields) => ({
  search_item: "Heartstopper",
  search_item_timestamp: date,
  time: at(date),
  search_results: 20,
  sum_bundle: null,
  percent_complete: 1,
  p0: p50 * 0.8,
  p25: p50 * 0.9,
  p50,
  p75: p50 * 1.1,
  p100: p50 * 1.5,
  mean: p50,
  std: p50 * 0.1,
  ...fields,
});

test.describe("What a chart shows", () => {
  test("bins start at round prices", () => {
    const shops = [499999, 500000, 500000, 549999, 555555, 599999, 600000];
    const { start, end, size } = roundBins([...shops, ...shops, ...shops]);
    // a little less than a round price counts as that price
    expect([size, start, end].map(Math.round)).toEqual([1e5, 498000, 698000]);
    expect(roundBins([5, 5, 5]).start).toBeCloseTo(4.99);
  });

  test("one high price does not make the others flat", () => {
    const history = [100, 110, 105].map((p50) => search("2024-01-01", p50));
    const misread = [...history, search("2024-02-01", 100, { p100: 1e6 })];
    expect(priceEnd(misread, true)).toBeLessThan(250);
    expect(priceEnd(misread, false)).toBeGreaterThan(1e6);
    expect(priceEnd([], true)).toBe(1);
  });

  test("a gap splits the band", () => {
    const history = ["2024-01-01", "2024-02-01", "2024-06-01"];
    const runs = splitRuns(history.map((date) => search(date, 100)));
    expect(runs.map((run) => run.length)).toEqual([2, 1]);
  });

  test("a box for each search, or for each month", () => {
    const history = [
      search("2024-01-02", 100, { p0: 10 }),
      search("2024-01-04", 200),
      search("2024-01-06", 600, { p100: 5000 }),
      search("2024-05-06", 300),
    ];
    const range = [at("2024-01-01"), at("2024-06-01")];
    const { unit, boxes } = toBoxes(history, range, 600);
    expect(unit).toBe("month");
    expect(boxes).toHaveLength(2);
    // the medians of the numbers, and the real lowest and highest price
    expect(boxes[0]).toMatchObject({ p0: 10, p50: 200, p100: 5000 });
    expect(new Date(boxes[0].time).toISOString()).toMatch(/^2024-01-16T12/);
    const zoomed = toBoxes(history, [range[0], range[0] + 9 * DAY], 600);
    expect(zoomed.unit).toBe("search");
    expect(zoomed.boxes.map(({ p50 }) => p50)).toEqual([100, 200, 600]);
  });
});

// About shows the same chart as the page of an item, from this request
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
  await page.route("**/api/v2/query/random_listing", (route) =>
    route.fulfill({ json: history }),
  );
  await page.goto("/about");
  const chart = page.getByRole("group", {
    name: "Prices of Heartstopper over time",
  });
  await expect(chart).toBeVisible();
  return chart;
}
const drawn = (chart) =>
  expect(chart.locator(".cartesianlayer .trace").first()).toBeAttached();
const isPressed = (page, name) =>
  expect(page.getByRole("button", { name, exact: true })).toHaveClass(
    /btn-primary/,
  );
const values = (chart) => chart.locator(".values");
const dates = (chart) => chart.locator(".xtick").allTextContents();

test.describe("The price history", () => {
  test("has periods", async ({ page }) => {
    const chart = await openHistory(page);
    await drawn(chart);
    await isPressed(page, "1 year");
    const year = await dates(chart);
    await page.getByRole("button", { name: "All", exact: true }).click();
    await expect.poll(() => dates(chart)).not.toEqual(year);
    expect((await dates(chart)).join()).toContain("2022");
    // the gap is dotted, and not a line through half a year
    await expect(page.getByText("Dotted: no searches for 60 d")).toBeVisible();
  });

  test("starts with enough searches, and only has useful periods", async ({
    page,
  }) => {
    const few = [0, 20, 40, 60].map((i) => search(month(i), 1e6));
    await drawn(await openHistory(page, few));
    await isPressed(page, "All");
    await page.unrouteAll();
    await drawn(await openHistory(page, few.slice(0, 1)));
    await expect(
      page.getByRole("group", { name: "Time", exact: true }),
    ).toHaveCount(0);
    await expect(page.locator(".annotation")).toHaveText("1.0mlatest");
  });

  test("shows the same prices as band and as boxes", async ({ page }) => {
    const chart = await openHistory(page);
    await drawn(chart);
    const prices = await chart.locator(".ytick").allTextContents();
    await expect(chart.locator(".boxlayer path.box")).toHaveCount(0);
    await page.getByRole("button", { name: "Box", exact: true }).click();
    await expect(page.getByText("lowest to highest")).toBeVisible();
    await expect(chart.locator(".boxlayer path.box")).not.toHaveCount(0);
    expect(await chart.locator(".ytick").allTextContents()).toEqual(prices);
    await expect(
      page.getByText(/^▲ 1 \w+ higher than shown, up to 9.0m$/),
    ).toBeVisible();
    // only a combined box says what it stands for
    await expect(page.getByText("Each box is typical of the")).toBeVisible();
    await chart.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(values(chart)).toContainText("Oct 2025");
    await expect(values(chart)).toContainText("median 1.4m");
    await expect(values(chart)).toContainText("typical of 4 searches");
  });

  test("hides unusual prices, and tells how many", async ({ page }) => {
    const chart = await openHistory(page);
    await drawn(chart);
    await expect(page.getByText("1 of 68 searches hidden")).toBeVisible();
    const prices = await chart.locator(".ytick").allTextContents();
    await page.getByLabel("Hide unusual prices").uncheck();
    await expect(page.getByText("searches hidden")).toHaveCount(0);
    await expect
      .poll(() => chart.locator(".ytick").allTextContents())
      .not.toEqual(prices);
  });

  test("shows values with the keyboard", async ({ page }) => {
    const chart = await openHistory(page);
    await drawn(chart);
    await chart.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(values(chart)).toContainText("2025-10-19 00:00");
    await expect(values(chart)).toContainText("results 20");
    await page.keyboard.press("ArrowLeft");
    await expect(values(chart)).toContainText("2025-10-17");
    await page.keyboard.press("Escape");
    await expect(values(chart)).toHaveCount(0);
  });

  test("zooms with the mouse, without cutting a box", async ({ page }) => {
    const chart = await openHistory(page);
    await drawn(chart);
    await page.getByRole("button", { name: "Box", exact: true }).click();
    const before = await dates(chart);
    await chart.scrollIntoViewIfNeeded();
    const { x, y, width } = await chart.boundingBox();
    await page.mouse.move(x + width * 0.3, y + 100);
    await page.mouse.down();
    await page.mouse.move(x + width * 0.7, y + 120, { steps: 4 });
    await page.mouse.up();
    await expect.poll(() => dates(chart)).not.toEqual(before);
    // without the space for the numbers and for the latest price
    const [left, right] = [x + 42, x + width - 52];
    for (const box of await chart.locator(".boxlayer path.box").all()) {
      const own = await box.boundingBox();
      expect(own.x).toBeGreaterThanOrEqual(left - 2);
      expect(own.x + own.width).toBeLessThanOrEqual(right + 2);
    }
    await page.getByRole("button", { name: "Reset zoom" }).click();
    await expect.poll(() => dates(chart)).toEqual(before);
  });

  test("tells if no price could be read", async ({ page }) => {
    const missing = { p0: null, p25: null, p50: null, p75: null, p100: null };
    await page.route("**/api/v2/query/random_listing", (route) =>
      route.fulfill({ json: [search(month(0), 1, missing)] }),
    );
    await page.goto("/about");
    await expect(page.getByText("No price could be read")).toBeVisible();
    await expect(page.locator(".js-plotly-plot")).toHaveCount(0);
  });

  test("tells if the chart could not be loaded", async ({ page }) => {
    await page.route("**/cdn.plot.ly/**", (route) => route.abort());
    const chart = await openHistory(page);
    await expect(chart.getByRole("alert")).toHaveText(
      "The chart could not be loaded.",
    );
    // it tries again
    await page.unroute("**/cdn.plot.ly/**");
    await page.getByRole("button", { name: "Box", exact: true }).click();
    await drawn(chart);
    await expect(chart.getByRole("alert")).toHaveCount(0);
  });
});

test.describe("The price history on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  /** Fingers as the browser reports them. */
  const touch = (chart, type, ...places) =>
    chart.evaluate(
      (element, [type, places]) => {
        const { left, top } = element.getBoundingClientRect();
        places.forEach((x, i) =>
          element.dispatchEvent(
            new PointerEvent(type, {
              pointerId: i + 10,
              pointerType: "touch",
              clientX: left + x,
              clientY: top + 100,
              bubbles: true,
            }),
          ),
        );
      },
      [type, places],
    );

  test("shows values, which do not cover the latest price", async ({
    page,
  }) => {
    const chart = await openHistory(page);
    await drawn(chart);
    await chart.scrollIntoViewIfNeeded();
    for (const x of [60, 170, 320]) {
      await chart.tap({ position: { x, y: 150 } });
      await expect(values(chart)).toBeVisible();
      const box = await values(chart).boundingBox();
      const latest = await chart.locator(".annotation").boundingBox();
      expect(box.x + box.width).toBeLessThanOrEqual(latest.x);
      expect(box.x).toBeGreaterThanOrEqual(0);
    }
    await page.locator("h1").tap();
    await expect(values(chart)).toHaveCount(0);
  });

  test("zooms with two fingers, and scrolls the page with one", async ({
    page,
  }) => {
    const chart = await openHistory(page);
    await drawn(chart);
    await expect(chart).toHaveCSS("touch-action", "pan-y");
    const before = await dates(chart);
    await touch(chart, "pointerdown", 150, 200);
    await touch(chart, "pointermove", 80, 280);
    await touch(chart, "pointerup", 80, 280);
    await expect.poll(() => dates(chart)).not.toEqual(before);
    await expect(values(chart)).toHaveCount(0);
    await page.getByRole("button", { name: "Reset zoom" }).click();
    await expect.poll(() => dates(chart)).toEqual(before);
    // the browser cancels the touch when it scrolls
    await touch(chart, "pointerdown", 150);
    await touch(chart, "pointermove", 155);
    await expect(values(chart)).toBeVisible();
    await touch(chart, "pointercancel", 155);
    await expect(values(chart)).toHaveCount(0);
  });
});

test("an upload shows its prices as bars, or as dots if there are few", async ({
  page,
}) => {
  const upload = (item, prices) => ({
    screenshot: { name: `${item}.png`, timestamp: "2024-01-04T13:55:00" },
    search: { item, results: prices.length },
    paginator: { current: 1, total: 1 },
    body: {
      entries: prices.map((price, i) => ({
        id: `${i}`,
        store_name: "a",
        bundle: 1,
        price,
        quantity: 1,
      })),
    },
  });
  const many = Array.from({ length: 30 }, (_, i) => 500000 + (i % 6) * 20000);
  await page.route("**/api/v2/data/known/slim.json", (route) =>
    route.fulfill({
      json: {
        payload: [
          upload("Sunburst", [...many, 1e9]),
          upload("Heartstopper", [5, 6, 6]),
        ],
      },
    }),
  );
  await page.goto("/listing/known");
  const [bars, dots] = ["Sunburst", "Heartstopper"].map((name) =>
    page.getByRole("img", { name: `How the prices of ${name} are` }),
  );
  await expect(bars.locator(".barlayer .point").first()).toBeAttached();
  await expect(page.getByText("1 higher than shown, up to 1.0b")).toBeVisible();
  await expect(dots.locator(".points path")).toHaveCount(4); // with the median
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
    await expect(page.getByLabel("Type")).toHaveValue(type);
    await expect(page.locator("label", { hasText: /^\s*Y/ })).toHaveCount(
      type === "histogram" ? 0 : 1,
    );
  }
});
