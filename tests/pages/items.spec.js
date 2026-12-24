import { test, expect } from "@playwright/test";

test.describe("Items browse page", () => {
  test("renders heading and title", async ({ page }) => {
    await page.goto("/items");
    await expect(page).toHaveTitle("OwlRepo | Items");
    await expect(page.locator("h1")).toHaveText("Items");
  });

  test("renders 20 table rows (one page)", async ({ page }) => {
    await page.goto("/items");
    const rows = page.locator("table tbody tr");
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    const count = await rows.count();
    expect(count).toBe(20);
  });

  test("search filters results via ?q=", async ({ page }) => {
    await page.goto("/items?q=ilbi");
    const rows = page.locator("table tbody tr");
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(20);
  });

  test("?keyword= works as search alias", async ({ page }) => {
    await page.goto("/items?keyword=ilbi");
    const rows = page.locator("table tbody tr");
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);
  });

  test("pagination works with ?page=2", async ({ page }) => {
    await page.goto("/items?page=2");
    const rows = page.locator("table tbody tr");
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    const count = await rows.count();
    expect(count).toBe(20);
    // page 2 should have active class on "2"
    await expect(page.locator(".pagination .active")).toContainText("2");
  });

  test("item links match /items/[slug] pattern", async ({ page }) => {
    await page.goto("/items");
    const rows = page.locator("table tbody tr");
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    const firstLink = rows.first().locator("a").first();
    const href = await firstLink.getAttribute("href");
    expect(href).toMatch(/^\/items\/[a-z0-9_]+$/);
  });

  test("shows last modified text", async ({ page }) => {
    await page.goto("/items");
    await expect(page.getByText(/last modified/i)).toBeVisible({
      timeout: 30_000,
    });
  });

  test("a search continues on the next page", async ({ page }) => {
    await page.goto("/items?q=scroll");
    const names = page.locator("tbody tr td:first-child");
    await expect(names).toHaveCount(20);
    await expect(page.locator("th[aria-sort]")).toHaveCount(0);
    const first = await names.allTextContents();
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page.locator(".page-item.active")).toHaveText("2");
    const second = await names.allTextContents();
    expect(first.filter((name) => second.includes(name))).toEqual([]);

    // an order that was chosen stays too
    await page.goto("/items?q=scroll&sort=p50&dir=asc");
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(/sort=p50&dir=asc/);
    await expect(page.locator("th[aria-sort=ascending]")).toHaveCount(1);
  });

  test("all page links fit on the smallest phones", async ({ page }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 640 });
      await page.goto("/items?page=9");
      const links = page.locator(".pagination .page-link:visible");
      const boxes = await links.evaluateAll((all) =>
        all.map((link) => link.getBoundingClientRect().toJSON()),
      );
      expect(boxes.length).toBeGreaterThanOrEqual(7);
      expect(Math.min(...boxes.map((box) => box.left))).toBeGreaterThan(0);
      expect(Math.max(...boxes.map((box) => box.right))).toBeLessThan(width);
      expect(new Set(boxes.map((box) => box.top)).size, "one line").toBe(1);
    }
  });

  test("the search field follows links and the back button", async ({
    page,
  }) => {
    await page.goto("/items", { waitUntil: "networkidle" });
    const field = page.getByLabel("Search items");
    await field.fill("zzzzqqq");
    await page.getByRole("link", { name: "Show all items" }).click();
    await expect(page.locator("tbody tr")).toHaveCount(20);
    await expect(field).toHaveValue("");
    await page.goBack();
    await expect(field).toHaveValue("zzzzqqq");
  });
});
