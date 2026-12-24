import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

for (const path of ["/", "/items", "/summary", "/upload", "/charts"]) {
  test(`${path} does not scroll sideways on a phone`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(extra).toBeLessThanOrEqual(0);
  });
}

test("prices fit on a phone", async ({ page }) => {
  await page.goto("/items");
  const table = page.locator(".table-responsive");
  await expect(table).toBeVisible();
  const extra = await table.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(extra).toBeLessThanOrEqual(0);
});

test("the menu closes after choosing a page", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  const link = page.locator("nav a.nav-link", { hasText: "Items" });
  await link.click();
  await expect(page).toHaveURL("/items");
  await expect(link).toBeHidden();
});

test("the buttons of Plotly do not cover the title on Summary", async ({
  page,
}) => {
  await page.goto("/summary");
  await expect(page.locator(".gtitle")).toBeVisible({ timeout: 30_000 });
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator(".modebar")).toBeHidden();
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator(".modebar")).toBeVisible();
});

for (const width of [360, 375, 390, 430]) {
  for (const path of ["/summary", "/upload"]) {
    test(`the calendar on ${path} fits at ${width} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path);
      const calendar = page.locator("#cal-heatmap");
      const months = calendar.locator(".graph-domain");
      await expect(months).toHaveCount(6, { timeout: 30_000 });
      // it grows to its size
      await page.waitForTimeout(1000);
      const extra = await calendar.evaluate(
        (el) => el.scrollWidth - el.clientWidth,
      );
      expect(extra).toBeLessThanOrEqual(0);
      await expect(calendar.locator(".graph-legend rect")).toHaveCount(5);

      // the message is centered above the day
      const day = months.nth(2).locator("rect.graph-rect").nth(15);
      await day.hover();
      const message = calendar.locator(".ch-tooltip");
      await expect(message).toBeVisible();
      const [a, b] = [await day.boundingBox(), await message.boundingBox()];
      const middle = (box) => box.x + box.width / 2;
      expect(Math.abs(middle(a) - middle(b))).toBeLessThan(2);
      expect(b.y + b.height).toBeLessThanOrEqual(a.y);
    });
  }
}
