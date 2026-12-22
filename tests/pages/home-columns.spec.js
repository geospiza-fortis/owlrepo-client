import { test, expect } from "@playwright/test";
import { countParts, fitColumns } from "../../src/lib/columns.js";

const tallest = (heights, starts) =>
  Math.max(
    ...starts.map((start, i) =>
      heights.slice(start, starts[i + 1]).reduce((sum, x) => sum + x, 0),
    ),
  );

// all ways to place items in order, to compare with
function best(heights, columns) {
  if (columns === 1) return heights.reduce((sum, x) => sum + x, 0);
  let result = Infinity;
  for (let i = 0; i <= heights.length; i++) {
    const first = heights.slice(0, i).reduce((sum, x) => sum + x, 0);
    result = Math.min(
      result,
      Math.max(first, best(heights.slice(i), columns - 1)),
    );
  }
  return result;
}

test.describe("Fitting columns", () => {
  test("finds the shortest columns", () => {
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) {
      const heights = Array.from(
        { length: 1 + Math.floor(random() * 9) },
        () => 100 + random() * 1500,
      );
      const columns = 1 + (i % 5);
      const starts = fitColumns(heights, columns);
      expect(starts[0]).toBe(0);
      expect(starts.length).toBeLessThanOrEqual(columns);
      expect(tallest(heights, starts)).toBeCloseTo(best(heights, columns), 1);
    }
  });

  test("handles no items", () => {
    expect(fitColumns([], 4)).toEqual([]);
  });

  test("splits only what is taller than the screen and the rest", () => {
    expect(countParts([3000, 300, 300], 1, 800)).toEqual([1, 1, 1]);
    expect(countParts([1700, 1700, 1700], 3, 800)).toEqual([1, 1, 1]);
    expect(countParts([1700, 300, 300], 3, 2000)).toEqual([1, 1, 1]);
    expect(countParts([3000, 300, 300], 3, 800)).toEqual([3, 1, 1]);
  });
});

test.describe("Home columns", () => {
  const layout = (page) =>
    page.locator(".guide .card").evaluateAll((cards) =>
      cards.map((card) => {
        const { x, y, bottom } = card.getBoundingClientRect();
        return { title: card.querySelector("h5").innerText, x, y, bottom };
      }),
    );

  for (const width of [390, 800, 1024, 1366, 1920]) {
    test(`categories are whole and in order at ${width} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expect(page.locator(".guide .card").first()).toBeVisible();
      const cards = await layout(page);
      const titles = cards.map((card) => card.title);
      expect(new Set(titles).size).toBe(titles.length);
      cards.slice(1).forEach((card, i) => {
        const before = cards[i];
        if (card.x === before.x)
          expect(card.y).toBeGreaterThanOrEqual(before.bottom);
        else expect(card.x).toBeGreaterThan(before.x);
      });
    });
  }

  test("fits again when the window changes", async ({ page }) => {
    const columns = async () =>
      new Set((await layout(page)).map((card) => card.x)).size;
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto("/");
    await expect(page.locator(".guide .card").first()).toBeVisible();
    expect(await columns()).toBeGreaterThan(1);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(columns).toBe(1);
  });
});
