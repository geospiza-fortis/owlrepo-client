import { test, expect } from "@playwright/test";

test.describe("Home on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("folds the filters and the introduction", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const slider = page.locator('input[type="range"]').first();
    const about = page.getByText("This is a site to browse");
    await expect(page.locator("#search-box")).toBeVisible();
    await expect(slider).toBeHidden();
    await expect(about).toBeHidden();
    await expect(page.getByText("changelog")).toBeHidden();

    const button = page.getByRole("button", { name: "About this site" });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(about).toBeVisible();
    await expect(page.getByText("changelog")).toBeVisible();
    await button.click();
    await expect(about).toBeHidden();
  });

  test("the folded line follows the settings", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const button = page.getByRole("button", { name: /^Filters/ });
    await expect(button).toHaveText(
      "Filters: over 500k, median, grey after 28 days",
    );
    await button.click();
    const sliders = page.locator('input[type="range"]');
    await sliders.nth(0).fill("7");
    await sliders.nth(1).fill("100000");
    await page.locator("select").selectOption("mean");
    await expect(button).toHaveText(
      "Filters: over 100k, average, grey after 7 days",
    );
    await page.waitForTimeout(300);
    await page.reload({ waitUntil: "networkidle" });
    await expect(button).toHaveText(
      "Filters: over 100k, average, grey after 7 days",
    );
    await expect(sliders.first()).toBeHidden();
  });

  test("starts with the prices and does not jump", async ({ page }) => {
    await page.addInitScript(() => {
      window.shift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.shift += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/", { waitUntil: "networkidle" });
    const card = page.locator(".guide .card").first();
    await expect(card).toBeVisible();
    expect((await card.boundingBox()).y).toBeLessThan(450);
    expect(await page.evaluate(() => window.shift)).toBeLessThan(0.1);
  });
});

test("Home shows everything on a larger screen", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator('input[type="range"]').first()).toBeVisible();
  await expect(page.getByText("This is a site to browse")).toBeVisible();
  await expect(page.getByText("changelog")).toBeVisible();
  await expect(page.getByText("About this site")).toBeHidden();
  await expect(page.getByRole("button", { name: /^Filters/ })).toBeHidden();
});

test("Home does not jump with a saved price filter", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    window.shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.shift += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/");
  const rows = page.locator(".guide [data-item]");
  await expect(rows.first()).toBeVisible();
  const before = await rows.count();
  await page.getByRole("button", { name: /Filters/ }).click();
  await page.locator('input[type="range"]').nth(1).fill("50000");
  await expect.poll(() => rows.count()).toBeGreaterThan(before);

  await page.reload();
  await expect.poll(() => rows.count()).toBeGreaterThan(before);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.shift)).toBeLessThan(0.1);
});
