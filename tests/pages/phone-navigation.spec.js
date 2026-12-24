import { test, expect } from "@playwright/test";

const PHONE = { width: 390, height: 844 };
const tabs = (page) => page.getByRole("navigation", { name: "Main pages" });
const jump = (page) => page.getByRole("combobox", { name: "Go to an item" });
const options = (page) => page.locator("#jump-items").getByRole("option");
const top = (locator) => locator.evaluate((e) => e.getBoundingClientRect().top);

test.use({ viewport: PHONE });

for (const width of [360, 390, 767]) {
  test(`the bars fit at ${width} pixels, and mark the page`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const [path, tab, search] of [
      ["/", "Home", "Search items"],
      ["/items", "Items", "Search items"],
      ["/items?q=scroll", "Items", "Search items"],
      ["/summary", "Summary", "Filter this table"],
      ["/about", "More", "Go to an item"],
      ["/upload", "More", "Go to an item"],
    ]) {
      await page.goto(path, { waitUntil: "networkidle" });
      const all = tabs(page).locator(".tab");
      await expect(all).toHaveText(["Home", "Items", "Summary", "More"]);
      for (const box of await all.all()) {
        const size = await box.boundingBox();
        expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
      }
      await expect(tabs(page).locator(".tab.active")).toHaveText(tab);
      await expect(page.locator("nav.navbar")).toBeHidden();
      const fields = page.locator("input[type=search]:visible");
      await expect(fields).toHaveCount(1);
      await expect(fields).toHaveAttribute("placeholder", search);
      await expect(fields).toHaveAttribute("aria-label", search);
      const field = await fields.boundingBox();
      expect(field.y + field.height).toBeLessThanOrEqual(56);
      expect(field.x + field.width).toBeLessThanOrEqual(width);
      const extra = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      expect(extra).toBeLessThanOrEqual(0);

      // nothing is covered at the end
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      const footer = await page.locator("footer").boundingBox();
      expect(footer.y + footer.height).toBeLessThanOrEqual(
        await top(tabs(page)),
      );
    }
  });
}

test("a larger screen has the menu, and the search in the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 844 });
  for (const path of ["/", "/items", "/summary", "/about"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.locator("nav.navbar")).toBeVisible();
    await expect(tabs(page)).toBeHidden();
    await expect(jump(page)).toBeHidden();
    const field = page.getByRole("searchbox", { name: "Search items" });
    if (path === "/about") await expect(field).toHaveCount(0);
    else expect(await top(field)).toBeGreaterThan(100);
  }
});

test("the page of an item belongs to Items, and loads no list", async ({
  page,
}) => {
  const lists = [];
  page.on("request", (request) => {
    if (/pages\/summary|search_item_index/.test(request.url()))
      lists.push(request.url());
    if (/lato-latin-700/.test(request.url())) lists.push("bold font");
  });
  await page.goto("/items");
  await page.locator("tbody a").first().click();
  await expect(page).toHaveURL(/\/items\/.+/);
  await expect(
    tabs(page).getByRole("link", { name: "Items", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page.waitForLoadState("networkidle");
  expect(lists).toEqual([]);
  await jump(page).focus();
  await expect.poll(() => lists.length).toBe(1);
});

test('"More" has all other pages, and works with the keyboard', async ({
  page,
}) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  const more = tabs(page).locator("summary");
  const links = tabs(page).locator("li a");
  await expect(links.first()).toBeHidden();
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(links).toHaveText([
    "Upload",
    "Charts",
    "Explore",
    "Recommendations",
    "Personal",
    "Sign and Verify",
    "Forum",
    "Desktop Client (Github)",
    "About",
    "MapleLegends",
  ]);
  for (const link of await links.all()) {
    const { y, height } = await link.boundingBox();
    expect(y).toBeGreaterThanOrEqual(0);
    expect(height).toBeGreaterThanOrEqual(44);
  }
  await page.keyboard.press("Tab");
  await expect(links.first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(links.first()).toBeHidden();
  await expect(more).toBeFocused();

  await more.click();
  await page.locator("h1").click();
  await expect(links.first()).toBeHidden();
  await more.click();
  await links.nth(0).click();
  await expect(page).toHaveURL("/upload");
  await expect(links.first()).toBeHidden();
});

test("suggestions are the ones of Items, with the same prices", async ({
  page,
}) => {
  for (const text of ["glove", "scroll for", "ilbi"]) {
    await page.goto(`/items?q=${text}`);
    const rows = page.locator("tbody tr");
    const expected = (
      await rows.evaluateAll((all) =>
        all.map((row) =>
          [row.cells[0], row.cells[6]].map((cell) => cell.textContent.trim()),
        ),
      )
    ).slice(0, 6);
    expect(expected.length).toBeGreaterThan(0);
    await page.goto("/about", { waitUntil: "networkidle" });
    await jump(page).fill(text);
    await expect(options(page)).toHaveCount(expected.length);
    const found = await options(page).evaluateAll((all) =>
      all.map((option) =>
        [...option.children].map((part) => part.textContent.trim()),
      ),
    );
    expect(found).toEqual(expected);
  }
});

test("the search goes to an item with the keyboard", async ({ page }) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  const field = jump(page);
  await field.fill("glove");
  await expect(options(page).first()).toBeVisible();
  await expect(field).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(options(page).first()).toHaveAttribute("aria-selected", "true");
  await expect(field).toHaveAttribute(
    "aria-activedescendant",
    await options(page).first().getAttribute("id"),
  );
  await page.keyboard.press("Escape");
  await expect(options(page)).toHaveCount(0);
  await expect(field).toHaveValue("glove");
  await expect(field).toBeFocused();

  await page.keyboard.press("ArrowDown");
  const name = await options(page).first().locator("span").first().innerText();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/items\/.+/);
  await expect(page.locator("h1")).toHaveText(name);
  await expect(field).toHaveValue("");
  await expect(options(page)).toHaveCount(0);

  // without a choice
  await field.fill("glove");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/items?q=glove");
  await expect(page.getByRole("searchbox")).toHaveValue("glove");
});

test("a suggestion can be tapped, and the text can be cleared", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: PHONE,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  await page.goto("/about", { waitUntil: "networkidle" });
  await jump(page).fill("glove");
  await expect(options(page).first()).toBeVisible();
  await page.getByRole("button", { name: "Clear the search" }).tap();
  await expect(jump(page)).toHaveValue("");
  await expect(jump(page)).toBeFocused();
  await expect(options(page)).toHaveCount(0);
  await jump(page).fill("zzzzqqq");
  await expect(page.getByText("No items match your search")).toBeVisible();
  await jump(page).fill("glove");
  await options(page).first().tap();
  await expect(page).toHaveURL(/\/items\/.+/);
  await context.close();
});

test("says if the items for the search cannot be loaded", async ({ page }) => {
  await page.route("**/api/v2/pages/summary", (route) =>
    route.fulfill({ status: 502, json: {} }),
  );
  await page.goto("/about", { waitUntil: "networkidle" });
  await jump(page).fill("glove");
  await expect(page.getByText("The items could not be loaded")).toBeVisible();
});

for (const [path, list] of [
  ["/", ".guide [data-item]"],
  ["/items", "tbody tr"],
  ["/summary", ".tabulator-row"],
]) {
  test(`the search in the bar is the one of ${path}`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    const rows = page.locator(list);
    await expect(rows.first()).toBeVisible();
    const status = page.locator("main [role=status]").first();
    const all = await status.innerText();
    const field = page.getByRole("searchbox");

    // without a text, it scrolls away
    await page.evaluate(() => scrollTo(0, 300));
    await expect.poll(() => top(field)).toBeLessThan(0);
    await page.evaluate(() => scrollTo(0, 0));

    await field.fill("glove");
    await expect(status).not.toHaveText(all);
    await expect(rows.first()).toContainText(/glove/i);
    const some = await status.innerText();
    await field.blur();
    await page.evaluate(() => scrollTo(0, 300));
    await page.waitForTimeout(200);
    expect(await top(field)).toBeGreaterThanOrEqual(0);
    expect(await top(page.locator("header"))).toBe(0);

    // turning the phone moves the field into the page
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(field).toHaveValue("glove");
    await expect(status).toHaveText(some);
    await expect(page.locator("nav.navbar")).toBeVisible();
    await page.setViewportSize(PHONE);
    await expect(field).toHaveValue("glove");
    await expect(status).toHaveText(some);

    await page.getByRole("button", { name: "Clear the search" }).click();
    await expect(field).toHaveValue("");
    await expect(field).toBeFocused();
    await expect(status).toHaveText(all);

    // another page starts empty
    await field.fill("glove");
    await tabs(page)
      .getByRole("link", { name: path === "/" ? "Summary" : "Home" })
      .click();
    await expect(field).toHaveAttribute(
      "aria-label",
      path === "/" ? "Filter this table" : "Search items",
    );
    await expect(field).toHaveValue("");
  });
}

test("the search of Items follows the address, back and a reload", async ({
  page,
}) => {
  await page.goto("/items", { waitUntil: "networkidle" });
  const field = page.getByRole("searchbox");
  await field.fill("glove");
  await expect(page).toHaveURL("/items?q=glove");
  await page.locator("tbody a").first().click();
  await expect(page).toHaveURL(/\/items\/.+/);
  await expect(jump(page)).toHaveValue("");
  await page.goBack();
  await expect(page).toHaveURL("/items?q=glove");
  await expect(field).toHaveValue("glove");
  await page.reload();
  await expect(field).toHaveValue("glove");
  await expect(page.locator("tbody tr").first()).toContainText(/glove/i);
});

test("Summary can be filtered before the prices are there", async ({
  page,
}) => {
  let answer;
  const waiting = new Promise((resolve) => (answer = resolve));
  await page.route("**/api/v2/pages/summary", async (route) => {
    await waiting;
    await route.continue();
  });
  await page.goto("/summary");
  const field = page.getByRole("searchbox", { name: "Filter this table" });
  await expect(page.getByLabel("Rows")).toBeHidden();
  await field.fill("glove");
  answer();
  await expect(page.locator(".tabulator-row").first()).toContainText(/glove/i);
  await expect(field).toHaveValue("glove");
});

test("the tabs hide while the keyboard is open", async ({ page }) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  await jump(page).focus();
  await expect(tabs(page)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 500 });
  await expect(tabs(page)).toBeHidden();
  // the keyboard can close while the field keeps the focus
  await page.setViewportSize(PHONE);
  await expect(tabs(page)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 500 });
  await expect(tabs(page)).toBeHidden();
  await jump(page).blur();
  await expect(tabs(page)).toBeVisible();
});

for (const path of ["/items", "/summary", "/about"]) {
  test(`${path} does not jump while it loads`, async ({ page }) => {
    await page.addInitScript(() => {
      window.moved = [];
      new PerformanceObserver((list) => {
        for (const { sources } of list.getEntries())
          for (const { node } of sources)
            if (node?.parentElement?.closest("header, .page-search, nav"))
              window.moved.push(node.nodeName);
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(path, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.moved)).toEqual([]);
  });
}

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("all pages can be reached", async ({ page }) => {
    await page.goto("/about");
    const links = tabs(page).locator("a");
    await expect(links).toHaveCount(13);
    await tabs(page).locator("summary").click();
    await tabs(page).getByRole("link", { name: "Recommendations" }).click();
    await expect(page).toHaveURL("/recommendation");
    await jump(page).fill("glove");
    await jump(page).press("Enter");
    await expect(page).toHaveURL("/items?q=glove");
    await expect(page.locator("tbody tr").first()).toContainText(/glove/i);
  });
});
