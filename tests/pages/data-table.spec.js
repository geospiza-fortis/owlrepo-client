import { test, expect } from "@playwright/test";

const rows = (page) => page.locator(".tabulator-row");
const names = (page) =>
  rows(page).locator('[tabulator-field="search_item"]').allTextContents();

test("the number of rows keeps the search and the order", async ({ page }) => {
  await page.goto("/summary");
  await expect(rows(page).first()).toBeVisible();
  await page.getByLabel("Search items").fill("glove");
  await expect(rows(page).first()).toContainText(/glove/i);
  await page.locator('.tabulator-col[tabulator-field="p50"]').click();
  await page.locator('.tabulator-col[tabulator-field="p50"]').click();
  const before = await names(page);
  await chooseRows(page, "5");
  await expect(rows(page)).toHaveCount(5);
  expect(await names(page)).toEqual(before.slice(0, 5));
});

async function chooseRows(page, size) {
  await page.getByLabel("Rows").selectOption(size);
}

test("the number of rows is saved", async ({ page }) => {
  await page.goto("/summary");
  await expect(rows(page)).toHaveCount(10);
  await chooseRows(page, "20");
  await expect(rows(page)).toHaveCount(20);
  await page.waitForTimeout(300);
  await page.reload();
  await expect(rows(page)).toHaveCount(20);
  await expect(page.getByLabel("Rows")).toHaveValue("20");
});

test("turning a phone changes the layout, and keeps the search", async ({
  page,
}) => {
  const portrait = { width: 390, height: 800 };
  const landscape = { width: 800, height: 390 };
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.setViewportSize(portrait);
  await page.goto("/summary");
  const more = page.getByRole("button", { name: "More values" });
  await expect(more.first()).toBeVisible();
  const all = await names(page);
  await page.setViewportSize(landscape);
  await expect(more).toHaveCount(0);
  expect(await names(page)).toEqual(all);
  await page.setViewportSize(portrait);

  await page.getByLabel("Search items").fill("glove");
  await expect(rows(page).first()).toContainText(/glove/i);
  const before = await names(page);
  const average = page.locator('.tabulator-col[tabulator-field="mean"]');
  await expect(more.first()).toBeVisible();

  await page.setViewportSize(landscape);
  await expect(more).toHaveCount(0);
  await expect(average).toBeVisible();
  expect(await names(page)).toEqual(before);

  await page.setViewportSize(portrait);
  await expect(more.first()).toBeVisible();
  await expect(average).toBeHidden();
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
  await page.goto("/summary");
  const more = page.getByRole("button", { name: "More values" });
  await expect(more.first()).toBeVisible();
  await page.locator('.tabulator-page[data-page="3"]').click();
  const active = page.locator(".tabulator-page.active");
  await expect(active).toHaveText("3");
  const third = await names(page);
  await page.setViewportSize({ width: 800, height: 390 });
  await expect(more).toHaveCount(0);
  await expect(active).toHaveText("3");
  expect(await names(page)).toEqual(third);
});

test("turning a phone works right after a search without results", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/summary");
  await expect(rows(page).first()).toBeVisible();
  await page.waitForTimeout(1000);
  // the plot still has a row of the table before for half a second
  await page.getByLabel("Search items").fill("zzzzqqq");
  await page.setViewportSize({ width: 800, height: 390 });
  await page.waitForTimeout(1000);
  // an error replaces the page with a message
  await expect(page.getByText("No items match your search")).toBeVisible();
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
  await page.goto("/summary");
  await expect(rows(page).first()).toBeVisible();
  expect(await count()).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Items", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("Items");
  await expect.poll(count).toBe(0);
});
