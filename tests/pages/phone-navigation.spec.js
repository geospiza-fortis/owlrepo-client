import { test, expect } from "@playwright/test";

const PHONE = { width: 390, height: 844 };
const tabs = (page) => page.getByRole("navigation", { name: "Main pages" });
const jump = (page) => page.getByRole("combobox", { name: "Go to an item" });
const options = (page) => page.locator("#jump-items").getByRole("option");
const top = (locator) => locator.evaluate((e) => e.getBoundingClientRect().top);
/** The site scrolls smoothly, which can take longer than the next step. */
const scrollPage = (page, top) =>
  page.evaluate((top) => scrollTo({ top, behavior: "instant" }), top);
const PRICES = "**/api/v2/pages/summary";

/** Hold back the matching requests, until the result is called. */
async function hold(page, url) {
  let release;
  const waiting = new Promise((resolve) => (release = resolve));
  await page.route(url, async (route) => {
    await waiting;
    await route.continue().catch(() => {});
  });
  return release;
}

/** What the page is before its scripts run. */
function holdScripts(page) {
  test.skip(!!process.env.PW_DEV, "needs the build");
  return hold(page, "**/_app/**/*.js");
}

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
      await expect(tabs(page).locator(".tab[aria-current]")).toHaveText(tab);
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
      await scrollPage(page, 1e6);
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

test("loads the items again after an error, while the field has the focus", async ({
  page,
}) => {
  let requests = 0;
  let works = false;
  await page.route(PRICES, (route) => {
    requests++;
    return works ? route.continue() : route.abort();
  });
  await page.goto("/about", { waitUntil: "networkidle" });
  await jump(page).pressSequentially("sc");
  await expect(page.getByText("The items could not be loaded")).toBeVisible();
  // not for every letter
  const before = requests;
  await jump(page).pressSequentially("rol");
  expect(requests - before).toBeLessThanOrEqual(1);
  works = true;
  await jump(page).pressSequentially("l");
  await expect(options(page).first()).toBeVisible();
  await expect(jump(page)).toBeFocused();
});

test("suggestions get new prices after the old ones expire", async ({
  page,
}) => {
  await page.clock.install({ time: new Date() });
  let price = 1000;
  await page.route(PRICES, (route) =>
    route.fulfill({
      headers: { expires: new Date(Date.now() + 3600_000).toUTCString() },
      json: [
        {
          search_item: "Test Glove",
          search_item_timestamp: "2026-01-01T00:00:00",
          p50: price,
        },
      ],
    }),
  );
  await page.goto("/about", { waitUntil: "networkidle" });
  await jump(page).fill("glove");
  await expect(options(page)).toHaveText(/1k/);
  price = 2000;
  await jump(page).fill("test");
  await expect(options(page)).toHaveText(/1k/);
  await page.clock.fastForward("02:00:00");
  await jump(page).fill("glove");
  await expect(options(page)).toHaveText(/2k/);
});

test("new prices keep the chosen item, and errors keep the old prices", async ({
  page,
}) => {
  await page.clock.install({ time: new Date() });
  const names = ["Test Glove A", "Test Glove B"];
  let status = 200;
  let requests = 0;
  let waiting;
  await page.route(PRICES, async (route) => {
    requests++;
    const json = names.map((search_item, i) => ({
      search_item,
      search_item_timestamp: `2026-01-0${9 - i}T00:00:00`,
      p50: 1000,
    }));
    await waiting;
    await route.fulfill({
      status,
      headers: { expires: new Date(Date.now() + 3600_000).toUTCString() },
      json,
    });
  });
  await page.goto("/about", { waitUntil: "networkidle" });
  const field = jump(page);
  const chosen = page.locator("#jump-items [aria-selected=true]");
  await field.fill("test glove");
  await expect(options(page)).toHaveCount(2);

  // opening the list again with the keyboard asks for new prices
  await field.press("Escape");
  await page.clock.fastForward("02:00:00");
  let release;
  waiting = new Promise((resolve) => (release = resolve));
  names.unshift("Test Glove C");
  await field.press("ArrowDown");
  await expect(chosen).toContainText("Test Glove A");
  await expect.poll(() => requests).toBe(2);
  release();
  await expect(options(page)).toHaveCount(3);
  await expect(options(page).first()).toContainText("Test Glove C");
  await expect(chosen).toContainText("Test Glove A");

  // an error
  await page.clock.fastForward("04:00:00");
  status = 502;
  await field.fill("glove");
  await expect.poll(() => requests).toBe(3);
  await expect(options(page)).toHaveCount(3);
  const note = page.getByText("These prices may be out of date");
  await expect(note).toBeVisible();
  await field.fill("zzzz");
  await expect(page.getByText("The items could not be loaded")).toBeVisible();
  await expect(page.getByText("No items match")).toHaveCount(0);
  await expect(note).toHaveCount(0);

  // closing ends the next try
  const before = requests;
  await field.fill("glove t");
  await field.press("Escape");
  await page.clock.fastForward("00:05");
  await page.waitForTimeout(200);
  expect(requests).toBe(before);
});

test("the chosen suggestion is visible, and forgotten after closing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto("/about", { waitUntil: "networkidle" });
  await jump(page).fill("scroll");
  await expect(options(page)).toHaveCount(6);
  const panel = page.locator(".panel");
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("ArrowDown");
    await expect(options(page).nth(i)).toHaveAttribute("aria-selected", "true");
    const option = await options(page).nth(i).boundingBox();
    const box = await panel.boundingBox();
    expect(option.y).toBeGreaterThanOrEqual(box.y - 1);
    expect(option.y + option.height).toBeLessThanOrEqual(
      box.y + box.height + 1,
    );
  }
  const chosen = page.locator("#jump-items [aria-selected=true]");
  await page.keyboard.press("Escape");
  await jump(page).blur();
  await jump(page).focus();
  await expect(options(page)).toHaveCount(6);
  await expect(chosen).toHaveCount(0);
  await page.keyboard.press("ArrowDown");
  await expect(chosen).toHaveCount(1);
  await jump(page).blur();
  await jump(page).focus();
  await expect(options(page)).toHaveCount(6);
  await expect(chosen).toHaveCount(0);
});

test("the bar stays while the search for an item has a text", async ({
  page,
}) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  await scrollPage(page, 300);
  await expect.poll(() => top(jump(page))).toBeLessThan(0);
  await scrollPage(page, 0);
  await jump(page).fill("glove");
  await jump(page).blur();
  await scrollPage(page, 300);
  await page.waitForTimeout(200);
  expect(await top(page.locator("header"))).toBe(0);
  expect(await top(jump(page))).toBeGreaterThanOrEqual(0);
  // and also on the next page, if that has the text
  await jump(page).press("Enter");
  await expect(page).toHaveURL("/items?q=glove");
  await expect(page.getByRole("searchbox")).toHaveValue("glove");
  await scrollPage(page, 300);
  await page.waitForTimeout(200);
  expect(await top(page.locator("header"))).toBe(0);
});

for (const [path, found] of [
  ["/", ".guide [data-item]"],
  ["/items", "tbody tr"],
  ["/summary", ".tabulator-row"],
  ["/about", "#jump-items [role=option]"],
]) {
  test(`${path} keeps a text from before the scripts`, async ({ page }) => {
    const release = await holdScripts(page);
    await page.goto(path, { waitUntil: "commit" });
    const field = page.locator("input[type=search]:visible");
    await field.pressSequentially("glove");
    release();
    await expect(page.locator(found).first()).toContainText(/glove/i);
    await expect(field).toHaveValue("glove");
    await expect(field).toBeFocused();
  });
}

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
    await scrollPage(page, 300);
    await expect.poll(() => top(field)).toBeLessThan(0);
    await scrollPage(page, 0);

    await field.fill("glove");
    await expect(status).not.toHaveText(all);
    await expect(rows.first()).toContainText(/glove/i);
    const some = await status.innerText();
    await field.blur();
    await scrollPage(page, 300);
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
    // longer than Items waits for more letters
    await page.waitForTimeout(600);
    await expect(page).toHaveURL(path === "/" ? "/summary" : "/");
    await expect(field).toHaveValue("");
  });
}

test("a search of Items ends when people go on", async ({ page }) => {
  await page.goto("/items", { waitUntil: "networkidle" });
  const field = page.getByRole("searchbox");
  await field.fill("glove");
  await page.getByRole("link", { name: "Uploads" }).click();
  await expect(page).toHaveURL(/sort=n_owled/);
  await page.waitForTimeout(600);
  await expect(page).toHaveURL(/\/items\?sort=n_owled/);
  await expect(field).toHaveValue("");

  // also if the results are already on their way
  const release = await hold(page, /__data\.json.*q=glove/);
  const request = page.waitForRequest(/__data\.json.*q=glove/);
  await field.fill("glove");
  await request;
  await tabs(page).getByRole("link", { name: "Home" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.locator(".guide [data-item]").first()).toBeVisible();
  await scrollPage(page, 300);
  release();
  await page.waitForTimeout(600);
  await expect(page).toHaveURL("/");
  expect(await page.evaluate(() => scrollY)).toBe(300);
});

for (const slow of [true, false]) {
  test(`more letters do not undo a ${slow ? "slow" : "fast"} link of Items`, async ({
    page,
  }) => {
    await page.goto("/items", { waitUntil: "networkidle" });
    const field = page.getByRole("searchbox");
    const search = await hold(page, /__data\.json.*q=g(&|$)/);
    const sort = slow ? await hold(page, /__data\.json.*sort=/) : () => {};
    const request = page.waitForRequest(/__data\.json.*q=g(&|$)/);
    await field.pressSequentially("g");
    await request;
    // this waits while the first search is still loading
    await field.pressSequentially("love");
    await page.getByRole("link", { name: "Uploads" }).click();
    await page.waitForTimeout(600);
    sort();
    await expect(page).toHaveURL(/\/items\?sort=n_owled/);
    search();
    await page.waitForTimeout(600);
    await expect(page).toHaveURL(/\/items\?sort=n_owled/);
    await expect(field).toHaveValue("");
  });
}

test("letters after a slow link of Items are searched", async ({ page }) => {
  await page.goto("/items", { waitUntil: "networkidle" });
  const field = page.getByRole("searchbox");
  const release = await hold(page, /__data\.json.*sort=/);
  const request = page.waitForRequest(/__data\.json.*sort=/);
  const link = page.getByRole("link", { name: "Uploads" });
  await link.click();
  await request;
  // the link was only loaded early until now
  await page.waitForTimeout(200);
  await field.pressSequentially("glove");
  await page.waitForTimeout(600);
  release();
  await expect(page).toHaveURL("/items?q=glove");
  await expect(field).toHaveValue("glove");
  await expect(page.locator("tbody tr").first()).toContainText(/glove/i);
  // only once
  await link.click();
  await expect(page).toHaveURL(/q=glove&sort=n_owled/);
  await field.fill("scroll");
  await link.click();
  await page.waitForTimeout(600);
  await expect(page).toHaveURL(/q=glove&sort=n_owled/);
  await expect(field).toHaveValue("glove");
});

for (const [text, address] of [
  ["glove", "/items?q=glove"],
  ["", "/items"],
]) {
  test(`Items searches for "${text}" from before the scripts`, async ({
    page,
  }) => {
    const release = await holdScripts(page);
    await page.goto("/items?q=scroll", { waitUntil: "commit" });
    const field = page.getByRole("searchbox");
    await field.fill(text);
    release();
    await expect(page).toHaveURL(address);
    await expect(field).toHaveValue(text);
    if (text)
      await expect(page.locator("tbody tr").first()).toContainText(/glove/i);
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
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const release = await hold(page, PRICES);
  await page.goto("/summary");
  const field = page.getByRole("searchbox", { name: "Filter this table" });
  await expect(page.getByLabel("Rows")).toBeHidden();
  await field.pressSequentially("glove");
  // longer than the count of searches waits for more letters
  await page.waitForTimeout(1500);
  release();
  await expect(page.locator(".tabulator-row").first()).toContainText(/glove/i);
  await expect(field).toHaveValue("glove");
  // leaving the page ends it
  await field.pressSequentially("s");
  await tabs(page).getByRole("link", { name: "Home" }).click();
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});

test("Summary keeps its search if the prices cannot be loaded", async ({
  page,
}) => {
  let fail;
  const waiting = new Promise((resolve) => (fail = resolve));
  await page.route(PRICES, async (route) => {
    await waiting;
    await route.fulfill({ status: 502, json: {} });
  });
  await page.goto("/summary");
  const field = page.getByRole("searchbox", { name: "Filter this table" });
  await field.pressSequentially("glove");
  fail();
  await expect(page.getByText("The prices could not be loaded")).toBeVisible();
  await expect(field).toBeVisible();
  await expect(field).toHaveValue("glove");
  await expect(field).toBeFocused();
  await expect(page.getByText("Loading the prices")).toHaveCount(0);
  await expect(page.getByLabel("Rows")).toBeHidden();
});

/** Only the visible part of the page gets smaller with a keyboard. */
const simulateKeyboard = (page) =>
  page.addInitScript(() => {
    let keyboard = 0;
    Object.defineProperty(visualViewport, "height", {
      get: () => innerHeight - keyboard,
    });
    window.setKeyboard = (height, isTold = true) => {
      keyboard = height;
      if (isTold) visualViewport.dispatchEvent(new Event("resize"));
    };
  });

test("the tabs hide while the keyboard is open", async ({ page }) => {
  await simulateKeyboard(page);
  const setKeyboard = (height) =>
    page.evaluate((height) => window.setKeyboard(height), height);
  await page.goto("/sign", { waitUntil: "networkidle" });
  const fields = page.locator("textarea:visible");
  await fields.nth(0).focus();
  await expect(tabs(page)).toBeVisible();
  await setKeyboard(340);
  await expect(tabs(page)).toBeHidden();
  // the next field
  await fields.nth(1).focus();
  await page.waitForTimeout(200);
  await expect(tabs(page)).toBeHidden();
  // the keyboard can close while the field keeps the focus
  await setKeyboard(0);
  await expect(tabs(page)).toBeVisible();
  await setKeyboard(340);
  await expect(tabs(page)).toBeHidden();
  await fields.nth(1).blur();
  await expect(tabs(page)).toBeVisible();
});

test("the tabs follow the keyboard when the phone turns", async ({ page }) => {
  await simulateKeyboard(page);
  const setKeyboard = (height, isTold) =>
    page.evaluate((args) => window.setKeyboard(...args), [height, isTold]);
  await page.goto("/sign", { waitUntil: "networkidle" });
  await page.locator("textarea:visible").first().focus();
  await setKeyboard(340);
  await expect(tabs(page)).toBeHidden();
  // it closes at the same time
  await setKeyboard(0, false);
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(tabs(page)).toBeVisible();
  // it stays open, then closes and opens again
  await page.setViewportSize(PHONE);
  await setKeyboard(340);
  await expect(tabs(page)).toBeHidden();
  await setKeyboard(175, false);
  await page.setViewportSize({ width: 667, height: 375 });
  await page.waitForTimeout(200);
  await expect(tabs(page)).toBeHidden();
  await setKeyboard(0);
  await expect(tabs(page)).toBeVisible();
  await setKeyboard(175);
  await expect(tabs(page)).toBeHidden();
});

test("a keyboard from before the scripts hides the tabs", async ({ page }) => {
  await simulateKeyboard(page);
  const release = await holdScripts(page);
  await page.goto("/about", { waitUntil: "commit" });
  await jump(page).focus();
  await page.evaluate(() => window.setKeyboard(340));
  await expect(tabs(page)).toBeVisible();
  release();
  await expect(tabs(page)).toBeHidden();
});

test("a turned phone never loses the tabs", async ({ page }) => {
  // some browsers make the whole page smaller for the keyboard
  await page.goto("/sign", { waitUntil: "networkidle" });
  await page.locator("textarea:visible").first().focus();
  await page.setViewportSize({ width: 390, height: 500 });
  await page.waitForTimeout(200);
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(tabs(page)).toBeVisible();
});

test("the bars keep clear of the edges of the screen", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chrome can simulate the edges");
  await page.setViewportSize({ width: 667, height: 375 });
  const insets = { top: 30, right: 40, bottom: 20, left: 50 };
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setSafeAreaInsetsOverride", { insets });
  for (const path of ["/about", "/items"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    const field = page.locator("input[type=search]:visible");
    const getBoxes = async () => {
      const boxes = [];
      for (const part of [page.locator("header"), page.locator("header img")])
        boxes.push(await part.boundingBox());
      return [...boxes, await field.boundingBox()];
    };
    const boxes = await getBoxes();
    const [header, logo, search] = boxes;
    expect(header).toEqual({ x: 0, y: 0, width: 667, height: 86 });
    expect(logo.x).toBeGreaterThanOrEqual(insets.left);
    expect(logo.y).toBeGreaterThanOrEqual(insets.top);
    expect(search.x).toBeGreaterThanOrEqual(logo.x + logo.width);
    expect(search.y).toBeGreaterThanOrEqual(insets.top);
    expect(search.x + search.width).toBeLessThanOrEqual(667 - insets.right);
    expect(await top(page.locator("h1"))).toBeGreaterThanOrEqual(86);
    // nothing moves when the bar starts to stay
    await field.focus();
    await expect(page.locator("header")).toHaveCSS("position", "fixed");
    expect(await getBoxes()).toEqual(boxes);
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    expect(extra).toBeLessThanOrEqual(0);
  }
});

for (const path of ["/", "/items", "/summary", "/about"]) {
  test(`${path} does not jump while it loads`, async ({ page }) => {
    await page.addInitScript(() => {
      window.moved = [];
      new PerformanceObserver((list) => {
        for (const { sources } of list.getEntries())
          for (const { node } of sources) {
            const element = node?.closest ? node : node?.parentElement;
            if (element?.closest("header, .page-search, nav"))
              window.moved.push(node.nodeName);
          }
      }).observe({ type: "layout-shift", buffered: true });
    });
    const release = await holdScripts(page);
    await page.goto(path, { waitUntil: "commit" });
    const parts = page.locator(
      "header, header img, input[type=search]:visible, .tab",
    );
    const getBoxes = () =>
      parts.evaluateAll((all) =>
        all.map((e) => {
          const { x, y, width, height } = e.getBoundingClientRect();
          return [e.tagName, x, y, width, height];
        }),
      );
    // from the HTML, once the styles are there
    await expect(tabs(page)).toHaveCSS("position", "fixed");
    await page.waitForFunction(() =>
      [...document.querySelectorAll("link[rel=stylesheet]")].every(
        (link) => link.sheet,
      ),
    );
    const before = await getBoxes();
    expect(before).toHaveLength(7);
    release();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
    expect(await getBoxes()).toEqual(before);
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
