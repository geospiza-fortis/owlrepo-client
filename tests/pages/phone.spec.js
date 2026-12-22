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
