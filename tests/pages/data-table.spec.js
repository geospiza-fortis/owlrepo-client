import { test, expect } from "@playwright/test";

// the first of its tables
const table = (page) => page.locator(".data-table").first();
const rows = (page) => table(page).locator(".tabulator-row");
const names = (page) =>
  rows(page).locator('[tabulator-field="name"]').allTextContents();

test("turning a phone changes the layout, and keeps the order", async ({
  page,
}) => {
  const portrait = { width: 390, height: 800 };
  const landscape = { width: 800, height: 390 };
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.setViewportSize(portrait);
  await page.goto("/recommendation");
  const more = page.getByRole("button", { name: "More values" });
  await expect(more.first()).toBeVisible();
  const all = await names(page);
  await page.setViewportSize(landscape);
  await expect(more).toHaveCount(0);
  expect(await names(page)).toEqual(all);
  await page.setViewportSize(portrait);

  await table(page).locator('.tabulator-col[tabulator-field="p25"]').click();
  await expect.poll(() => names(page)).not.toEqual(all);
  const before = await names(page);
  const results = table(page).locator(
    '.tabulator-col[tabulator-field="search_results"]',
  );
  await expect(more.first()).toBeVisible();

  await page.setViewportSize(landscape);
  await expect(more).toHaveCount(0);
  await expect(results).toBeVisible();
  expect(await names(page)).toEqual(before);

  await page.setViewportSize(portrait);
  await expect(more.first()).toBeVisible();
  await expect(results).toBeHidden();
  expect(await names(page)).toEqual(before);

  // a smaller window without another layout
  await page.setViewportSize({ width: 330, height: 800 });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const [holder, row] = [".tabulator-tableHolder", ".tabulator-row"].map(
          (selector) => document.querySelector(selector),
        );
        return holder.scrollWidth <= holder.clientWidth && row.clientWidth > 0;
      }),
    )
    .toBe(true);
  expect(errors).toEqual([]);
});

test("turning a phone keeps the page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/recommendation");
  const more = page.getByRole("button", { name: "More values" });
  await expect(more.first()).toBeVisible();
  const last = page.locator(".data-table").nth(2);
  const names = () =>
    last.locator('.tabulator-row [tabulator-field="name"]').allTextContents();
  await last.locator('.tabulator-page[data-page="3"]').click();
  const active = last.locator(".tabulator-page.active");
  await expect(active).toHaveText("3");
  const third = await names();
  await page.setViewportSize({ width: 800, height: 390 });
  await expect(more).toHaveCount(0);
  await expect(active).toHaveText("3");
  expect(await names()).toEqual(third);
});

test("nothing watches a table after leaving the page", async ({ page }) => {
  await page.addInitScript(() => {
    window.watched = new Map();
    const Original = window.ResizeObserver;
    window.ResizeObserver = class extends Original {
      observe(target, options) {
        super.observe(target, options);
        window.watched.set(
          this,
          (window.watched.get(this) ?? []).concat(target),
        );
      }
      unobserve(target) {
        super.unobserve(target);
        const targets = window.watched.get(this) ?? [];
        window.watched.set(
          this,
          targets.filter((other) => other !== target),
        );
      }
      disconnect() {
        super.disconnect();
        window.watched.delete(this);
      }
    };
  });
  const count = () =>
    page.evaluate(() => [...window.watched.values()].flat().length);
  await page.goto("/recommendation");
  await expect(rows(page).first()).toBeVisible();
  expect(await count()).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Items", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("Items");
  await expect.poll(count).toBe(0);
});
