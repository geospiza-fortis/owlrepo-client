import { test, expect } from "@playwright/test";
import { fitColumns } from "../../src/lib/columns.ts";

const FRAME = 111;

const makeGroups = (sizes, type = (i) => Math.floor(i / 3)) =>
  sizes.map((size, g) =>
    Array.from({ length: size }, (_, i) => ({
      id: `${g}-${i}`,
      type: type(i),
      height: 33,
    })),
  );

const sum = (list) => list.reduce((a, b) => a + b, 0);

/** Heights of the columns, and the size of the parts of split groups. */
function measure(groups, starts) {
  const rows = groups.flatMap((group, g) =>
    group.map((row) => ({ ...row, g })),
  );
  const at = starts.map((id) => rows.findIndex((row) => row.id === id));
  expect(at[0]).toBe(0);
  const columns = at.map((from, i) => rows.slice(from, at[i + 1]));
  expect(columns.every((column) => column.length)).toBe(true);
  const heights = columns.map(
    (column) =>
      sum(column.map((row) => row.height)) +
      FRAME * new Set(column.map((row) => row.g)).size,
  );
  const parts = columns.flatMap((column) =>
    [...new Set(column.map((row) => row.g))]
      .map((g) => [column.filter((row) => row.g === g).length, groups[g]])
      .filter(([size, group]) => size < group.length)
      .map(([size]) => size),
  );
  return { heights, parts, splits: starts.filter((id) => !id.endsWith("-0")) };
}

const score = (heights) => 2 * Math.max(...heights) - Math.min(...heights);

/** The most even columns for each number of splits, by trying all of them. */
function tryAll(groups, count) {
  // where a column can start, and the height above that without its own frame
  const starts = [];
  let top = 0;
  let rows = 0;
  for (const group of groups) {
    group.forEach((row, i) => {
      const at = rows++;
      if (i === 0) starts.push({ at, top, bottom: top, split: 0 });
      else if (i >= 4 && group.length - i >= 4)
        starts.push({ at, top: top - FRAME, bottom: top, split: 1 });
      if (i === 0) top += FRAME;
      top += row.height;
    });
  }
  const found = [];
  const visit = (at, heights, splits) => {
    const last = [...heights, top - starts[at].top];
    const mean = sum(last) / count;
    const uneven =
      sum(last.map((height) => (height - mean) ** 2)) +
      (count - last.length) * mean ** 2;
    if (!(found[splits]?.uneven <= uneven))
      found[splits] = { uneven, score: score(last) };
    if (last.length === count) return;
    for (let i = at + 1; i < starts.length; i++) {
      if (starts[i].split && starts[i].at - starts[at].at < 4) continue;
      const height = starts[i].bottom - starts[at].top;
      visit(i, [...heights, height], splits + starts[i].split);
    }
  };
  visit(0, [], 0);
  return found;
}

test.describe("Fitting columns", () => {
  test("finds the same as trying all columns", () => {
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 150; i++) {
      const sizes = Array.from({ length: 1 + Math.floor(random() * 5) }, () =>
        Math.ceil(random() ** 2 * 16),
      );
      // every row has another type, so all splits are equally good
      const groups = makeGroups(sizes, (row) => row);
      for (const row of groups.flat()) row.height = 25 + random() * 30;
      const count = 2 + (i % 3);
      const starts = fitColumns(groups, count, FRAME);
      const { heights, splits, parts } = measure(groups, starts);
      expect(starts.length).toBeLessThanOrEqual(count);
      for (const part of parts) expect(part).toBeGreaterThanOrEqual(4);

      // more splits only count if they are more even than fewer
      const options = [];
      for (const option of tryAll(groups, count))
        if (option && !(option.uneven >= options.at(-1)?.uneven))
          options.push(option);
      const lowest = Math.min(...options.map((option) => option.score));
      const wanted = options.find((option) => option.score <= 1.1 * lowest);
      expect(score(heights), `${sizes} in ${count}`).toBeCloseTo(
        wanted.score,
        3,
      );
      expect(splits.length).toBeLessThan(count);
    }
  });

  for (const [name, sizes] of [
    ["the default filter", [10, 36, 21, 16, 3, 7, 12, 7, 49]],
    ["all prices", [81, 85, 81, 70, 22, 7, 12, 7, 74]],
  ]) {
    test(`columns are about the same height with ${name}`, () => {
      const groups = makeGroups(sizes);
      for (const count of [2, 3, 4, 5, 6]) {
        const { heights } = measure(groups, fitColumns(groups, count, FRAME));
        expect(heights).toHaveLength(count);
        expect(Math.min(...heights) / Math.max(...heights)).toBeGreaterThan(
          0.8,
        );
      }
    });
  }

  test("does not split one column, few rows, or what is even already", () => {
    const wholes = (sizes, count) =>
      measure(makeGroups(sizes), fitColumns(makeGroups(sizes), count, FRAME))
        .splits;
    expect(fitColumns([], 4, FRAME)).toEqual([]);
    expect(fitColumns(makeGroups([90, 3]), 1, FRAME)).toEqual(["0-0"]);
    expect(wholes([7, 2, 1], 5)).toEqual([]);
    expect(wholes([20, 21, 20], 3)).toEqual([]);
  });

  test("splits one huge category over all columns", () => {
    const groups = makeGroups([200]);
    const { heights } = measure(groups, fitColumns(groups, 4, FRAME));
    expect(heights).toHaveLength(4);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(150);
  });

  test("keeps the columns while they are good", () => {
    const groups = makeGroups([10, 36, 21, 16, 3, 7, 12, 7, 49]);
    const before = fitColumns(groups, 5, FRAME);
    const fewer = groups.map((group) => group.filter((_, i) => i % 9 !== 5));
    expect(fitColumns(fewer, 5, FRAME, before)).toEqual(before);
    const search = [groups[8]];
    expect(fitColumns(search, 5, FRAME, before)).toEqual(
      fitColumns(search, 5, FRAME),
    );
  });
});

test.describe("Home columns", () => {
  const layout = (page) =>
    page.locator(".guide .card").evaluateAll((cards) =>
      cards.map((card) => {
        const { x, y, bottom } = card.getBoundingClientRect();
        return { title: card.querySelector("h2").innerText, x, y, bottom };
      }),
    );

  for (const width of [390, 800, 1024, 1366, 1920]) {
    test(`categories are in order at ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expect(page.locator(".guide .card").first()).toBeVisible();
      const cards = await layout(page);
      const titles = cards.map((card) => card.title);
      if (width === 390) expect(titles.join()).not.toContain("continued");
      // a part of a category follows the part before it, in another column
      expect(new Set(titles.filter((x) => !x.includes("continued"))).size).toBe(
        new Set(titles.map((x) => x.replace(/\s*\(continued\)/, ""))).size,
      );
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

  test("a slider step does little work", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/");
    await expect(page.locator(".guide .card").first()).toBeVisible();
    await page.getByRole("button", { name: "Settings" }).click();
    const slider = page.locator('input[type="range"]').nth(1);
    await slider.fill("0");
    await slider.fill("400000");

    const { measured, added } = await page.evaluate(async () => {
      let measured = 0;
      const original = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function () {
        if (this.closest(".guide")) measured++;
        return original.call(this);
      };
      let added = 0;
      const observer = new MutationObserver((list) => {
        for (const { addedNodes } of list)
          for (const node of addedNodes) added += node.nodeName === "TR";
      });
      const grid = document.querySelector(".guide");
      observer.observe(grid, { childList: true, subtree: true });
      const slider = document.querySelectorAll('input[type="range"]')[1];
      for (const value of [450000, 500000, 550000, 600000]) {
        slider.value = value;
        slider.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise((done) => requestAnimationFrame(() => done()));
      }
      Element.prototype.getBoundingClientRect = original;
      return { measured, added };
    });
    // these steps only hide rows whose height is known
    expect(measured).toBe(0);
    // rows are only built again if they move to another card
    expect(added).toBeLessThan(150);
  });
});
