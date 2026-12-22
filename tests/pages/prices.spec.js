import { test, expect } from "@playwright/test";
import {
  dropOutliers,
  dropOutliersBy,
  generateSummary,
  typicalLimit,
  validSearches,
} from "../../src/lib/prices.ts";

test.describe("Price calculations", () => {
  test("drops a misread price", () => {
    const prices = [100, 101, 99, 102, 98, 100000];
    expect(dropOutliers(prices)).toEqual([100, 101, 99, 102, 98]);
    const items = prices.map((p50) => ({ p50 }));
    expect(dropOutliersBy(items, (item) => item.p50)).toHaveLength(5);
  });

  test("keeps everything if there is nothing to compare", () => {
    expect(dropOutliers([5])).toEqual([5]);
    expect(dropOutliers([])).toEqual([]);
    // all distances are 0, so every price would be dropped
    expect(dropOutliers([5, 5, 5])).toEqual([5, 5, 5]);
  });

  test("summarizes prices", () => {
    const summary = generateSummary([1, 2, 3, 4, 5]);
    const values = Object.fromEntries(summary.map((x) => [x.key, x.value]));
    expect(values).toMatchObject({ count: 5, min: 1, p50: 3, max: 5, mean: 3 });
  });

  test("limits a chart only if a price is far above the others", () => {
    expect(typicalLimit([{ p75: 100, p100: 120 }])).toBeNull();
    expect(typicalLimit([{ p75: 100, p100: 9000 }])).toBe(150);
    expect(typicalLimit([])).toBeNull();
  });

  test("uses searches of which enough results were read", () => {
    const search = { search_item: "a", percent_complete: 0.7 };
    const history = [
      search,
      { ...search, percent_complete: 0.5 },
      { ...search, search_item: "b" },
    ];
    expect(validSearches(history, "a")).toEqual([search]);
  });
});

for (const [path, url, text] of [
  ["/", "**/api/v2/pages/home", "The prices could not be loaded"],
  ["/summary", "**/api/v2/pages/summary", "The prices could not be loaded"],
  ["/charts", "**/api/v2/pages/charts", "The prices could not be loaded"],
  ["/about", "**/api/v2/query/random_listing", "could not be loaded"],
  ["/upload", "**/api/v2/query/top_uploaders", "could not be loaded"],
  [
    "/recommendation",
    "**/api/v2/query/scrolls_predict",
    "The recommendations could not be loaded",
  ],
]) {
  test(`${path} says when its data is not available`, async ({ page }) => {
    await page.route(url, (route) =>
      route.fulfill({ status: 502, json: { error: "unavailable" } }),
    );
    await page.goto(path);
    await expect(
      page.locator(".alert-danger", { hasText: text }).first(),
    ).toBeVisible();
  });
}
