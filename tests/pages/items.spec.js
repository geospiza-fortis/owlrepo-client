import { test, expect } from "@playwright/test";

test.describe("Items browse page", () => {
  test("renders heading and title", async ({ page }) => {
    await page.goto("/items");
    await expect(page).toHaveTitle("Items | OwlRepo");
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

  test("shows how old the prices are", async ({ request, page }) => {
    const items = await (
      await request.get("/api/v2/query/search_item_index")
    ).json();
    const dates = Object.fromEntries(
      items.map((item) => [item.search_item, item.search_item_timestamp]),
    );
    await page.goto("/items");
    const day = 24 * 3600_000;
    for (const row of await page.locator("tbody tr").all()) {
      const name = await row.locator("a").innerText();
      const days = Math.floor((Date.now() - new Date(dates[name])) / day);
      const limit = [6, 4, 2].find((weeks) => days > weeks * 7);
      const cell = row.locator("td").nth(1);
      // the time zones of the server and this test can differ
      if ([14, 15, 28, 29, 42, 43].includes(days)) continue;
      await expect(cell.locator("[class^=age-]")).toHaveCount(limit ? 1 : 0);
      if (!limit) continue;
      await expect(cell.locator(`.age-${limit}`)).toHaveText(/^20[\d-]{8}$/);
      await expect(cell).toContainText(`(older than ${limit} weeks)`);
    }
  });

  test("links to Upload and the question about it", async ({ page }) => {
    await page.goto("/items");
    const note = page.locator("main p", { hasText: "The best way to help" });
    await expect(note.getByRole("link")).toHaveText([
      "upload owl searches",
      "worth uploading",
    ]);
    await note.getByRole("link").last().click();
    await expect(page).toHaveURL("/explore?show=worth-uploading");
  });
});

test.describe("The order of Items", () => {
  const order = (page) => page.getByRole("group", { name: "Order" });
  const marked = (page) => order(page).locator("[aria-current]");
  const dates = (page) => page.locator("tbody tr td:nth-child(2)");

  test("can be chosen, and stays for a search", async ({ page }) => {
    await page.goto("/items", { waitUntil: "networkidle" });
    await expect(marked(page)).toHaveText("Most uploads");
    await order(page).getByRole("link", { name: "Newest first" }).click();
    await expect(page).toHaveURL("/items?sort=search_item_timestamp&dir=desc");
    await expect(marked(page)).toHaveText("Newest first");
    const isSorted = async () => {
      const all = (await dates(page).allTextContents()).map((text) =>
        text.trim().slice(0, 10),
      );
      expect(all.length).toBeGreaterThan(1);
      expect(all).toEqual([...all].sort((a, b) => b.localeCompare(a)));
    };
    await isSorted();
    await page.getByLabel("Search items").fill("glove");
    await expect(page).toHaveURL(
      "/items?q=glove&sort=search_item_timestamp&dir=desc",
    );
    await expect(marked(page)).toHaveText("Newest first");
    await expect(page.locator("tbody tr").first()).toContainText(/glove/i);
    await isSorted();
    await order(page).getByRole("link", { name: "Most uploads" }).click();
    await expect(page).toHaveURL("/items?q=glove&sort=n_owled&dir=desc");
    await expect(marked(page)).toHaveText("Most uploads");
  });

  test("shows the best matches first if nothing is chosen", async ({
    page,
  }) => {
    await page.goto("/items", { waitUntil: "networkidle" });
    await page.getByLabel("Search items").fill("glove");
    await expect(page).toHaveURL("/items?q=glove");
    await expect(order(page).getByRole("link")).toHaveCount(2);
    await expect(marked(page)).toHaveCount(0);
    // an unknown order is none
    await page.goto("/items?q=glove&sort=nope");
    await expect(marked(page)).toHaveCount(0);
    await expect(page.locator("th[aria-sort]")).toHaveCount(0);
    for (const other of ["sort=p50&dir=desc", "sort=n_owled&dir=asc"]) {
      await page.goto(`/items?${other}`);
      await expect(page.locator("th[aria-sort]")).toHaveCount(1);
      await expect(marked(page)).toHaveCount(0);
    }
  });
});

test.describe("Without scripts, Items", () => {
  test.use({ javaScriptEnabled: false });
  test("has the prices, their age and the order", async ({ page }) => {
    await page.goto("/items");
    await page.getByRole("link", { name: "Newest first" }).click();
    await expect(page).toHaveURL(/sort=search_item_timestamp&dir=desc/);
    await expect(page.locator("tbody tr")).toHaveCount(20);
    await expect(page.locator(".legend")).toBeVisible();
  });
});

test("Summary leads to the newest items, and nothing links to it", async ({
  page,
  request,
}) => {
  const answer = await request.get("/summary", { maxRedirects: 0 });
  expect(answer.status()).toBe(302);
  await page.goto("/summary");
  await expect(page).toHaveURL("/items?sort=search_item_timestamp&dir=desc");
  await expect(page.locator("h1")).toHaveText("Items");
  for (const path of ["/", "/items", "/about", "/upload", "/explore"]) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator("a[href*='/summary']")).toHaveCount(0);
  }
});
