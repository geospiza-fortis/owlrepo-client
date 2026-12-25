import { test, expect } from "@playwright/test";
import {
  dropOutliers,
  dropOutliersBy,
  generateSummary,
  validSearches,
} from "../../src/lib/prices.ts";

test.describe("Price calculations", () => {
  test("drops a misread price", () => {
    const prices = [100, 101, 99, 102, 98, 100000];
    expect(dropOutliers(prices)).toEqual([100, 101, 99, 102, 98]);
    const items = prices.map((p50) => ({ p50 }));
    expect(dropOutliersBy(items, (item) => item.p50)).toHaveLength(5);
  });

  test("drops a price far away, also if most prices are equal", () => {
    expect(dropOutliers([100, 100, 100, 100, 10000])).toEqual(
      Array(4).fill(100),
    );
    expect(dropOutliers([100, 101, 99, 102, 98, 1])).not.toContain(1);
  });

  test("keeps a normal price next to nearly equal ones", () => {
    const prices = [1000, 1000, 1001, 1001, 999, 1100];
    expect(dropOutliers(prices)).toEqual(prices);
  });

  test("keeps everything if there is nothing to compare", () => {
    expect(dropOutliers([5])).toEqual([5]);
    expect(dropOutliers([])).toEqual([]);
    expect(dropOutliers([5, 5, 5])).toEqual([5, 5, 5]);
    // no distance to compare with, so every price would be dropped
    expect(dropOutliers([0, 0, 0, 7])).toEqual([0, 0, 0, 7]);
  });

  test("summarizes prices", () => {
    const summary = generateSummary([1, 2, 3, 4, 5]);
    const values = Object.fromEntries(summary.map((x) => [x.key, x.value]));
    expect(values).toMatchObject({ count: 5, min: 1, p50: 3, max: 5, mean: 3 });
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
  ["/explore", "**/api/v2/pages/charts", "The prices could not be loaded"],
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
