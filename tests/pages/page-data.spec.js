import { test, expect } from "@playwright/test";
import { toSlug } from "../../src/lib/slug.js";

const get = async (request, path) => {
  const res = await request.get(`/api/v2/${path}`);
  expect(res.status(), path).toBe(200);
  return res;
};

test.describe("Page data", () => {
  for (const page of ["home", "summary", "charts"]) {
    test(`${page} is cached until the export expires`, async ({ request }) => {
      const res = await get(request, `pages/${page}`);
      expect(res.headers()["content-encoding"]).toBe("gzip");
      expect(res.headers()["expires"]).toBeTruthy();
      expect(res.headers()["last-modified"]).toBeTruthy();
    });
  }

  test("has the same values as the export", async ({ request }) => {
    const index = await (await get(request, "query/search_item_index")).json();
    const summary = await (await get(request, "pages/summary")).json();
    const home = await (await get(request, "pages/home")).json();
    expect(summary).toHaveLength(index.length);
    summary.forEach((row, i) => expect(index[i]).toMatchObject(row));

    const byName = new Map(index.map((row) => [row.search_item, row]));
    expect(home.index.length).toBeGreaterThan(0);
    for (const row of home.index) {
      expect(byName.get(row.search_item)).toMatchObject(row);
    }
  });

  test("counts and history match the export", async ({ request }) => {
    const listing = await (
      await get(request, "query/search_item_listing")
    ).json();
    const { items } = await (await get(request, "pages/charts")).json();
    expect(items.reduce((sum, item) => sum + item.num_owls, 0)).toBe(
      listing.length,
    );

    // names with several words have an address with underscores
    const item = items.find((x) => /\w \w/.test(x.search_item));
    const history = await (
      await get(request, `items/${toSlug(item.search_item)}/history`)
    ).json();
    const rows = history.filter((x) => x.search_item === item.search_item);
    expect(rows).toHaveLength(item.num_owls);
  });

  test("unknown pages and items are not found", async ({ request }) => {
    for (const path of [
      "pages/nope",
      "pages/constructor",
      "items/nope/history",
    ])
      expect((await request.get(`/api/v2/${path}`)).status()).toBe(404);
  });

  for (const [path, unused] of [
    ["/", "query/search_item_index"],
    ["/charts", "query/search_item_listing"],
  ]) {
    test(`${path} downloads its data once`, async ({ page }) => {
      const urls = [];
      page.on("request", (req) => urls.push(req.url()));
      await page.goto(path, { waitUntil: "networkidle" });
      expect(urls.filter((url) => url.includes("/api/v2/pages/"))).toHaveLength(
        1,
      );
      expect(urls.some((url) => url.endsWith(unused))).toBe(false);
    });
  }

  test("choosing an item on Charts loads its history", async ({ page }) => {
    await page.goto("/charts");
    const { items } = await (
      await page.request.get("/api/v2/pages/charts")
    ).json();
    const rows = page.locator(".tabulator-row");
    await expect(rows.first()).toBeVisible();
    const count = Math.min(await rows.count(), items.length);
    for (let i = 0; i < count; i++) {
      const name = await rows
        .nth(i)
        .locator('[tabulator-field="search_item"]')
        .innerText();
      await rows.nth(i).click();
      await expect(
        page
          .getByRole("group", { name: `Prices of ${name} over time` })
          .last()
          .locator(".js-plotly-plot"),
      ).toBeVisible();
    }
    await expect(page.locator(".alert-danger")).toHaveCount(0);
  });

  test("Home remembers the settings", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const sliders = page.locator('input[type="range"]');
    await expect(sliders.nth(1)).toHaveValue("500000");
    await page.getByRole("button", { name: "Settings" }).click();
    await sliders.nth(0).fill("7");
    await sliders.nth(1).fill("100000");
    await page.waitForTimeout(300);
    await page.reload({ waitUntil: "networkidle" });
    await expect(sliders.nth(0)).toHaveValue("7");
    await expect(sliders.nth(1)).toHaveValue("100000");
  });
});
