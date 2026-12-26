import { spawn } from "node:child_process";
import { test, expect } from "@playwright/test";
import { dropOutliers, generateSummary } from "../../src/lib/prices.ts";
import { formatPrice } from "../../src/lib/utils.ts";

// A field that could not be read from a screenshot is null. It is shown as an
// empty cell and is not part of any number.
const WRONG = /\b(NaN|null|undefined|NULL)\b/;

test.describe("Calculations with missing prices", () => {
  test("leave them out", () => {
    const prices = [5, 6, null, 7, undefined, NaN];
    expect(generateSummary(prices)).toEqual(generateSummary([5, 6, 7]));
    expect(dropOutliers(prices)).toEqual(dropOutliers([5, 6, 7]));
    expect(dropOutliers([null, 5])).toEqual([5]);
  });

  test("work if all are missing", () => {
    const summary = generateSummary([null, null]);
    expect(summary).toHaveLength(generateSummary([1]).length);
    expect(summary[0]).toEqual({ key: "count", value: 0 });
    expect(summary.slice(1).every((row) => row.value === null)).toBe(true);
    expect(dropOutliers([null, null])).toEqual([]);
  });

  test("do not turn them into 0", () => {
    expect(formatPrice(null)).toBe("");
    expect(formatPrice(undefined)).toBe("");
    expect(formatPrice(0)).toBe("0");
  });
});

const entry = {
  id: "seller",
  store_name: "store",
  bundle: 1,
  price: 1000,
  quantity: 2,
};
const search = (item, results, entries) => ({
  screenshot: { timestamp: "2026-12-01T00:00:00", name: "a.png", sha1: "a" },
  search: { item, results },
  paginator: { current: 1, total: 1 },
  body: { entries },
});

test.describe("Listing with missing values", () => {
  test.beforeEach(async ({ page }) => {
    const payload = [
      search("Partly read", 4, [
        entry,
        { ...entry, price: null },
        { ...entry, price: 3000, id: null, store_name: null },
        { ...entry, price: 2000, bundle: null, quantity: null },
      ]),
      search("Without prices", 2, [
        { ...entry, price: null },
        { ...entry, price: null },
      ]),
      search(null, null, [entry]),
    ];
    await page.route("**/api/v2/data/missing/slim.json", (route) =>
      route.fulfill({ json: { payload } }),
    );
    await page.goto("/listing/missing");
  });

  // the rows of the summary as {key: [raw, clean]}
  const summary = (page, index) =>
    page
      .locator(".tabulator")
      .nth(index)
      .locator(".tabulator-row")
      .evaluateAll((rows) =>
        Object.fromEntries(
          rows.map((row) => {
            const [key, ...values] = [
              ...row.querySelectorAll(".tabulator-cell"),
            ].map((cell) => cell.textContent.trim());
            return [key, values];
          }),
        ),
      );

  test("calculates with the prices that were read", async ({ page }) => {
    await expect(page.getByText("Unknown item")).toBeVisible();
    const partly = await summary(page, 0);
    expect(partly.count).toEqual(["3", "3"]);
    expect(partly.min).toEqual(["1,000", "1,000"]);
    expect(partly.average).toEqual(["2,000", "2,000"]);
    expect(partly.std).toEqual(["816", "816"]);
    // these are still results
    await expect(page.getByText("with 4 results (100.0%)")).toBeVisible();
  });

  test("shows a listing without any price", async ({ page }) => {
    await expect(page.getByText("No price could be read.")).toHaveCount(1);
    const { count, ...others } = await summary(page, 1);
    expect(count).toEqual(["0", "0"]);
    expect(Object.values(others)).toEqual(Array(7).fill(["", ""]));
    // one price needs no chart
    await expect(page.getByText("All prices are the same.")).toHaveCount(1);
    await expect(page.locator(".js-plotly-plot")).toHaveCount(1);
    await expect(page.locator(".barlayer .point").first()).toBeAttached();
  });

  test("shows empty cells", async ({ page }) => {
    await expect(page.locator(".tabulator")).toHaveCount(4);
    await expect(page.getByText("1 results were captured.")).toBeVisible();
    const cells = page
      .locator(".tabulator")
      .last()
      .locator(".tabulator-row")
      .nth(1)
      .locator(".tabulator-cell");
    await expect(cells.nth(5)).toHaveText(/^\s*$/);
    expect(await page.locator("body").innerText()).not.toMatch(WRONG);
  });
});

async function startServer(env = {}) {
  const server = spawn(
    process.execPath,
    ["--import", "./tests/helpers/missing-exports.mjs", "build"],
    { env: { ...process.env, PORT: "0", ...env } },
  );
  const url = await new Promise((resolve, reject) => {
    let output = "";
    const read = (chunk) => {
      output += chunk;
      const port = output.match(/Listening on \S+:(\d+)/)?.[1];
      if (port) resolve(`http://localhost:${port}`);
    };
    server.stdout.on("data", read);
    server.stderr.on("data", read);
    server.once("exit", () => reject(new Error(output)));
  });
  return { server, url };
}

test("Items tells if the prices could not be loaded", async ({ page }) => {
  test.skip(!!process.env.PW_DEV, "needs the build");
  const { server, url } = await startServer({ FAIL: "1" });
  try {
    await page.goto(`${url}/items`);
    await expect(page.getByText("The items could not be loaded")).toBeVisible();
    await expect(page.getByText("No items match")).toHaveCount(0);
    await expect(page.getByText("0 items")).toHaveCount(0);
  } finally {
    server.kill();
  }
});

test.describe("Pages made from exports with missing values", () => {
  test.skip(!!process.env.PW_DEV, "needs the build");
  test.describe.configure({ mode: "serial" });

  let server;
  let url;
  test.beforeAll(async () => ({ server, url } = await startServer()));
  test.afterAll(() => server?.kill());

  const open = async (page, path) => {
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(url + path, { waitUntil: "networkidle" });
    expect(await page.locator("body").innerText()).not.toMatch(WRONG);
    expect(errors).toEqual([]);
  };

  test("Items", async ({ page }) => {
    await open(page, "/items");
    await expect(page.locator("tbody tr")).toHaveCount(14);
    const apple = page.locator("tbody tr", { hasText: "Onyx Apple" });
    await expect(apple.locator("td").nth(6)).toHaveText("");
    // without a price, an item is last in both directions
    for (const dir of ["asc", "desc"]) {
      await open(page, `/items?sort=p50&dir=${dir}`);
      await expect(page.locator("tbody tr").last()).toContainText("Onyx Apple");
    }
  });

  test("item page", async ({ page }) => {
    await open(page, "/items/heartstopper");
    const row = page.locator("tbody tr", { hasText: "2026-12-02" });
    await expect(row.locator("td").nth(9)).toHaveText("");
    await expect(
      page.getByText("30 results, 2026-12-03, see all"),
    ).toBeVisible();
    await expect(page.locator(".js-plotly-plot .trace").first()).toBeAttached();
  });

  test("item page without any date", async ({ page }) => {
    await open(page, "/items/scroll_without_a_date");
    await expect(page.locator("h1")).toHaveText("Scroll without a date");
    await expect(page.locator("tbody tr")).toHaveCount(1);
  });

  test("item page without any price", async ({ page }) => {
    await open(page, "/items/onyx_apple");
    await expect(
      page.getByText("No price could be read in the searches of this item."),
    ).toBeVisible();
    await expect(page.getByText("Median price")).toHaveCount(0);
    await expect(page.locator(".js-plotly-plot")).toHaveCount(0);
  });

  test("a rough estimate, with a price far above the others", async ({
    page,
  }) => {
    await open(page, "/items/maple_shield");
    await expect(page.locator(".price")).toHaveText("556k rough estimate");
    await expect(page.locator(".latest")).toContainText(
      "Only 6 results, 1 outlier left out, 2026-12-01, see all",
    );
    // the exact numbers, also for a screen reader
    const plot = page.getByRole("img", {
      name: "Median 556,000, typical range 500,000 to 600,000, lowest 450,000, highest 90,000,000, average 15,000,000",
    });
    await expect(plot.locator(".annotation")).toHaveText([
      "median 556k",
      "typical range 500k – 600k",
      "450klowest",
      "90.0mhighest",
    ]);
    // the box is wide enough to read
    const box = await plot.locator(".boxlayer path.box").boundingBox();
    expect(box.width).toBeGreaterThan(40);
  });

  test("Home", async ({ page }) => {
    await open(page, "/");
    const row = page.locator('[data-item="Onyx Apple"]');
    await expect(row.locator("td").last()).toHaveText("");
    await row.hover();
    await expect(row.locator(".tooltip-content")).toBeVisible();
    await expect(row.locator(".js-plotly-plot")).toHaveCount(0);
    expect(await page.locator("body").innerText()).not.toMatch(WRONG);
  });

  test("Core scrolls and the sitemap", async ({ page }) => {
    await open(page, "/explore");
    const sitemap = await (await page.request.get(`${url}/sitemap.xml`)).text();
    expect(sitemap).toContain("/items/onyx_apple");
    expect(sitemap.match(/\/items\//g)).toHaveLength(14);
  });

  test("Explore", async ({ page }) => {
    const sql = "SELECT search_item, p50 FROM items ORDER BY n_owled DESC";
    const hash = Buffer.from(JSON.stringify({ v: 1, sql })).toString("base64");
    await page.goto(`${url}/explore#q=${hash}`);
    const row = page.locator("table.table tbody tr", { hasText: "Onyx Apple" });
    await expect(row).toBeVisible({ timeout: 40_000 });
    await expect(row.locator("td").nth(1)).toHaveText("");
  });

  test("Worth uploading keeps to its limits", async ({ request }) => {
    const answer = await request.get(`${url}/api/v2/pages/worth-uploading`);
    expect((await answer.json()).rows.map(([name]) => name)).toEqual([
      "Scroll after 28 days",
      "Scroll after 365 days",
      "Scroll with 9 results",
    ]);
  });

  test("the server answers the questions of Explore like their SQL", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(180_000);
    await page.addInitScript(() => {
      navigator.clipboard.writeText = async (text) => (window.copied = text);
    });
    const databases = [];
    context.on("request", (request) => {
      if (/duckdb/.test(request.url())) databases.push(request.url());
    });
    const read = async () => {
      await page.getByRole("button", { name: "Copy Results" }).click();
      return [
        await page.evaluate(() => window.copied),
        await page.locator("table.table").innerHTML(),
      ];
    };
    // also with many items and searches, of which some are equal
    for (const site of [url, baseURL]) {
      await page.goto(`${site}/explore`);
      const links = page.getByRole("group", { name: "Questions" }).locator("a");
      for (const link of (await links.all()).slice(1)) {
        await page.goto(`${site}/explore`, { waitUntil: "networkidle" });
        databases.length = 0;
        await link.click();
        const answer = await read();
        expect(databases).toEqual([]);

        await page
          .getByRole("button", { name: "Write your own query" })
          .click();
        await page.getByRole("button", { name: /Run/ }).click();
        await expect(page).toHaveURL(/#q=/);
        const copy = page.getByRole("button", { name: "Copy Results" });
        await expect(copy).toBeVisible({ timeout: 60_000 });
        expect(await read()).toEqual(answer);
        expect(databases.length).toBeGreaterThan(0);
      }
    }
  });
});
