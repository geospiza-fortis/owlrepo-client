import { test, expect } from "@playwright/test";
import { latestSearch } from "../../src/lib/prices.ts";

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const ask = (page) => page.locator("main p", { hasText: "Last updated" });
const request = (page) => ask(page).locator("span");

/** The site keeps the uploads of a visitor in this database. */
const saveUpload = (page, time) =>
  page.evaluate(
    (timestamp) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("localforage");
        open.onerror = reject;
        open.onsuccess = () => {
          const put = open.result
            .transaction("keyvaluepairs", "readwrite")
            .objectStore("keyvaluepairs")
            .put([{ task_id: "a", timestamp }], "personal-uploads");
          put.onsuccess = resolve;
          put.onerror = reject;
        };
      }),
    new Date(time).toISOString(),
  );

/** Open the first item in the browser, a time after its last price. */
async function openItem(page, age) {
  const response = await page.request.get("/api/v2/query/search_item_index");
  const dates = Object.fromEntries(
    (await response.json()).map((item) => [
      item.search_item,
      Date.parse(item.search_item_timestamp),
    ]),
  );
  await page.goto("/items", { waitUntil: "networkidle" });
  const link = page.locator("tbody a").first();
  const name = await link.innerText();
  const now = dates[name] + age;
  await page.clock.setFixedTime(now);
  return {
    now,
    async open() {
      await link.click();
      await expect(page.locator("h1")).toHaveText(name);
      await expect(page.locator(".js-plotly-plot").first()).toBeVisible();
    },
  };
}

for (const [days, text] of [
  [5, null],
  [28, null],
  [29, "4 weeks"],
  [62, "8 weeks"],
  [100, "3 months"],
  [800, "2 years"],
]) {
  test(`an item with a price from ${days} days ago ${text ? "asks for a new one" : "does not ask"}`, async ({
    page,
  }) => {
    const item = await openItem(page, days * DAY + HOUR);
    await item.open();
    if (!text) return expect(ask(page)).toHaveCount(0);
    await expect(ask(page)).toHaveText(
      `Last updated ${text} ago. Seen it in game? Upload a screenshot or learn how.`,
    );
    await expect(request(page)).toBeVisible();
  });
}

for (const [hours, asks] of [
  [2, false],
  [20, true],
]) {
  test(`${asks ? "asks" : "does not ask"} again ${hours} hours after an upload`, async ({
    page,
  }) => {
    const item = await openItem(page, 40 * DAY);
    await page.goto("/personal", { waitUntil: "networkidle" });
    await saveUpload(page, item.now - hours * HOUR);
    await page.goto("/items", { waitUntil: "networkidle" });
    await item.open();
    await expect(ask(page)).toContainText("Last updated 5 weeks ago.");
    await page.waitForTimeout(500);
    await expect(request(page)).toBeVisible({ visible: asks });
  });
}

test("the age is the one of the last search with a price", () => {
  const search = (id, percent_complete, p50) => ({
    id,
    search_item: "a",
    percent_complete,
    p50,
  });
  const latest = (...history) => latestSearch(history, "a").id;
  const good = search("good", 0.9, 5);
  expect(latest(good, search("older", 1, 5))).toBe("good");
  expect(latest(search("bad", 0.6, 5), good)).toBe("good");
  expect(latest(search("empty", 1, null), search("bad", 0, 5), good)).toBe(
    "good",
  );
  expect(latest(search("bad", 0.6, 5), search("empty", 1, null))).toBe("bad");
});

test("a new search that was not read well does not hide an old price", async ({
  page,
}) => {
  const item = await openItem(page, 5 * DAY);
  // the values of the page are in one list, and objects have their places
  await page.route("**/__data.json*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    const values = json.nodes.findLast((node) => node?.data).data;
    const put = (value) => values.push(value) - 1;
    const [first, second] = values[values[0].listings].map((i) => values[i]);
    first.percent_complete = put(0.3);
    second.percent_complete = put(1);
    second.p50 = put(1000);
    second.search_item_timestamp = put(
      new Date(item.now - 40 * DAY).toISOString(),
    );
    await route.fulfill({ response, json });
  });
  await item.open();
  await expect(ask(page)).toContainText("Last updated 5 weeks ago.");
});

test("Home has no message, and does not jump", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    window.shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.shift += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator(".guide .card").first()).toBeVisible();
  await expect(page.locator(".alert")).toHaveCount(0);
  expect(await page.evaluate(() => window.shift)).toBeLessThan(0.01);
});
