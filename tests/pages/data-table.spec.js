import { test, expect } from "@playwright/test";

test("nothing watches a table after leaving the page", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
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
  await page.goto("/upload");
  await expect(page.locator(".tabulator-row").first()).toBeVisible();
  expect(await count()).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Items", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("Items");
  await expect.poll(count).toBe(0);
  expect(errors).toEqual([]);
});
