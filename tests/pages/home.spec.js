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
    await expect(page.getByText(/\d+ (items|shown)/)).toHaveCount(0);
    answer();
    await expect(page.getByText(/[1-9]\d* shown/)).toBeVisible();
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
    await expect(page.locator("main [data-loading]")).toHaveCount(1);
    await expect(page.getByText("0 items")).toHaveCount(0);
    answer();
    await expect(page.getByText("0 items")).toBeVisible();
    await expect(page.locator("main [data-loading]")).toHaveCount(0);
  });

  test("keeps the filters, also a price of 0", async ({ page }) => {
    const price = page.getByLabel(/^Hide prices/);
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

  test("shows all prices, and hides the cheap ones again", async ({ page }) => {
    await page.goto("/");
    const rows = page.locator(".guide [data-item]");
    await expect(rows.first()).toBeVisible();
    const before = await rows.count();
    const line = page.locator("main .controls");
    const hidden = Number((await line.innerText()).match(/(\d+) hidden/)[1]);
    await page.getByRole("button", { name: "Show all" }).click();
    await expect(rows).toHaveCount(before + hidden);
    await page.getByRole("button", { name: "Use 500k filter" }).click();
    await expect(rows).toHaveCount(before);
  });

  test("searches all prices, by full names and success rates", async ({
    page,
  }) => {
    const names = [
      "Scroll for Gloves for ATT 60%",
      "Scroll for Gloves for ATT 100%",
      "Scroll for Gloves for Magic Att. 60%",
      "Scroll for Earring for DEX 10%",
      "Scroll for Earring for DEX 100%",
      "[Mastery Book 30] Genesis",
      "Scroll for One-Handed Axe for ATT 60%",
      "Scroll for Two-handed Sword for ATT 60%",
    ];
    const places = [
      ["glove", "att", "60"],
      ["glove", "att", "100"],
      ["glove", "m.att", "60"],
      ["earring", "dex", "10"],
      ["earring", "dex", "100"],
      [],
      ["axe", "att", "60"],
      ["two-handed sword", "att", "60"],
    ];
    await page.route("**/api/v2/pages/home", (route) =>
      route.fulfill({
        json: {
          // all are below the filter
          index: names.map((search_item) => ({
            search_item,
            search_item_timestamp: "2026-12-01T00:00:00",
            p50: 1000,
          })),
          category: places.map(([category, stat, percent], i) => ({
            category,
            stat,
            percent,
            name: names[i],
          })),
        },
      }),
    );
    await page.goto("/", { waitUntil: "networkidle" });
    const rows = page.locator(".guide [data-item]");
    await expect(rows).toHaveCount(0);
    for (const [text, found] of [
      ["glove att", [0, 1]],
      ["magic att", [2]],
      ["60 glove", [0, 2]],
      ["earring dex 10%", [3]],
      ["glove attack", [0, 1]],
      ["1h axe", [6]],
      ["2h sword", [7]],
      ["two-handed sword", [7]],
      ["mastery", [5]],
      ["genisis", [5]],
      ["(", []],
    ]) {
      await page.locator("#search-box").fill(text);
      await expect
        .poll(async () => {
          const items = await rows.evaluateAll((all) =>
            all.map((row) => row.dataset.item),
          );
          return names.flatMap((name, i) => (items.includes(name) ? [i] : []));
        })
        .toEqual(found);
    }
  });
});
