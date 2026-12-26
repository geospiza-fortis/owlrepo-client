import { test, expect } from "@playwright/test";

test.describe("Home / Guide page", () => {
  test("renders page title and heading", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("MapleLegends Price Guide | OwlRepo");
    await expect(page.locator("h1")).toHaveText("MapleLegends prices");
  });

  test("renders card columns with price data", async ({ page }) => {
    await page.goto("/");
    const cards = page.locator(".guide .card");
    await expect(cards.first()).toBeVisible({ timeout: 30_000 });
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);
  });

  test("navbar contains expected links", async ({ page }) => {
    await page.goto("/");
    const nav = page.locator("nav.navbar");
    await expect(nav).toBeVisible();
    for (const text of ["Items", "Explore", "Your uploads", "About"]) {
      await expect(nav.getByText(text, { exact: false })).toBeVisible();
    }
  });

  test("/guide redirects to /", async ({ page }) => {
    await page.goto("/guide");
    await expect(page).toHaveURL("/");
  });

  test("shows no number of results before there are any", async ({ page }) => {
    let answer;
    const waiting = new Promise((resolve) => (answer = resolve));
    await page.route("**/api/v2/pages/home", async (route) => {
      await waiting;
      await route.continue();
    });
    await page.goto("/");
    await expect(page.locator("#search-box")).toBeVisible();
    await expect(page.getByText(/\d+ items/)).toHaveCount(0);
    answer();
    await expect(page.getByText(/[1-9]\d* items/)).toBeVisible();
  });

  test("shows that there are no prices if the answer is empty", async ({
    page,
  }) => {
    let answer;
    const waiting = new Promise((resolve) => (answer = resolve));
    await page.route("**/api/v2/pages/home", async (route) => {
      await waiting;
      await route.fulfill({ json: { index: [], category: [] } });
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.locator("#search-box").fill("glove");
    await expect(page.locator(".guide-container.loading")).toHaveCount(1);
    await expect(page.getByText("0 items")).toHaveCount(0);
    answer();
    await expect(page.getByText("0 items")).toBeVisible();
    await expect(page.locator(".guide-container.loading")).toHaveCount(0);
  });

  test("keeps the filters, also a price of 0", async ({ page }) => {
    const price = page.getByLabel(/prices less than/);
    await page.goto("/");
    await expect(page.locator(".guide .card").first()).toBeVisible();
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(price).toHaveValue("500000");
    await price.fill("0");
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.locator(".guide .card").first()).toBeVisible();
    await expect(price).toHaveValue("0");
  });
});
