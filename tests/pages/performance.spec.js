import { test, expect } from "@playwright/test";

const LIBRARIES = /plotly|d3js\.org|cal-heatmap/;

test("pages without charts do not load chart libraries", async ({ page }) => {
  const requests = [];
  page.on("request", (req) => requests.push(req.url()));
  for (const path of ["/items", "/", "/personal"]) {
    await page.goto(path, { waitUntil: "load" });
    await expect(page.locator("h1")).toBeVisible();
  }
  expect(requests.filter((url) => LIBRARIES.test(url))).toEqual([]);
});

test("charts load after moving between pages", async ({ page }) => {
  await page.goto("/items");
  await page.locator("tbody a").first().click();
  await expect(page).toHaveURL(/\/items\/.+/);
  await expect(page.locator(".js-plotly-plot").first()).toBeVisible({
    timeout: 30_000,
  });
});

test("Upload shows the upload activity", async ({ page }) => {
  await page.goto("/upload");
  await expect(page.locator("#cal-heatmap svg").first()).toBeVisible({
    timeout: 30_000,
  });
});

test("warmup loads the data", async ({ request }) => {
  const res = await request.get("/_ah/warmup");
  expect(res.status()).toBe(200);
});
