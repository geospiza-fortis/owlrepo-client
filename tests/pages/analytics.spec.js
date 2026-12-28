import { test, expect } from "@playwright/test";
import { encode } from "../../src/lib/components/explore/share.ts";

const LIVE = "https://owlrepo.com";
const LOADER = /googletagmanager\.com/;
const isGoogle = (url) => /google|doubleclick/.test(url.hostname);

/** The events that wait in the page, without the one for the open page. */
const all = (page) =>
  page.evaluate(() =>
    (window.dataLayer ?? [])
      .map((call) => [...call])
      .filter(([type]) => type === "event")
      .map(([, name, fields]) => ({ name, ...fields })),
  );
const events = async (page, name) =>
  (await all(page))
    .filter((event) => event.name === name)
    .map(
      ({
        name: _name,
        page_location: _location,
        page_title: _title,
        page_referrer: _referrer,
        ...fields
      }) => fields,
    );
const expectEvents = (page, name) => expect.poll(() => events(page, name));

/** Clicks must not need the page that they open. */
const ready = async (page, path) => {
  await page.goto(path);
  await expectEvents(page, "page_view").toHaveLength(1);
};
/** Scroll like people do. Without them, the page moves by itself. */
const scrollPage = (page, top, byPeople = true) =>
  page.evaluate(
    ([top, byPeople]) => {
      if (byPeople) dispatchEvent(new Event("wheel"));
      scrollTo({ top, behavior: "instant" });
    },
    [top, byPeople],
  );
const isPhone = (page) => page.setViewportSize({ width: 390, height: 844 });
const tabs = (page) => page.getByRole("navigation", { name: "Main pages" });

/** The build under the address of the live site. Nothing leaves this computer. */
async function serveLive(page, baseURL, onLoader) {
  const asked = [];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === LIVE) {
      // a page can be gone before its answer
      return route
        .fetch({ url: baseURL + url.pathname + url.search })
        .then((response) => route.fulfill({ response }))
        .catch(() => {});
    }
    if (isGoogle(url)) asked.push(url.href);
    if (LOADER.test(url.href) && onLoader) return onLoader(route);
    return route.abort();
  });
  return asked;
}

test.describe("Pages", () => {
  test("typing, orders and page numbers are one page", async ({ page }) => {
    await ready(page, "/items");
    const field = page.getByRole("searchbox", { name: "Search items" });
    await field.pressSequentially("scr");
    await expect(page).toHaveURL("/items?q=scr");
    await field.pressSequentially("oll");
    await expect(page).toHaveURL("/items?q=scroll");
    await page.getByRole("link", { name: "Newest first" }).click();
    await expect(page).toHaveURL(/sort=search_item_timestamp/);
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(/page=2/);
    expect(await events(page, "page_view")).toEqual([{ page_route: "/items" }]);

    await page.locator("tbody a").first().click();
    await expect(page).toHaveURL(/\/items\/./);
    await expectEvents(page, "page_view").toEqual([
      { page_route: "/items" },
      { page_route: "/items/[slug]" },
    ]);
    const [first, second] = (await all(page)).filter(
      ({ name }) => name === "page_view",
    );
    const { origin, href } = new URL(page.url());
    expect(first.page_location).toBe(`${origin}/items`);
    expect(first.page_title).toBe("Items | OwlRepo");
    expect(second.page_location).toBe(href);
    expect(second.page_title).toBe(await page.title());
    expect(second.page_title).not.toBe(first.page_title);
    expect(second.page_referrer).toBe(first.page_location);
    await page.goBack();
    await expectEvents(page, "page_view").toHaveLength(3);
  });

  test("addresses have no search and no query", async ({ page }) => {
    const sets = () =>
      page.evaluate(() =>
        window.dataLayer
          .map((call) => [...call])
          .filter(([type]) => type === "set")
          .map(([, fields]) => fields.page_location),
      );
    await ready(page, "/items?q=secret&utm_source=forum");
    expect(await sets()).toEqual([
      expect.stringMatching(/\/items\?utm_source=forum$/),
    ]);
    await ready(page, "/explore#q=secret");
    expect(await sets()).toEqual([expect.stringMatching(/\/explore$/)]);
  });

  test("a link of an assistant opens the same page, and Google gets its source", async ({
    page,
    baseURL,
  }) => {
    const tag = "?utm_source=assistant";
    for (const [path, query = ""] of [
      ["/items/onyx_apple"],
      ["/explore", `#q=${encode({ sql: "SELECT 1 AS one" })}`],
    ]) {
      await ready(page, path + tag + query);
      const [view] = await all(page);
      expect(view.page_location).toBe(baseURL + path + tag);
      await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
        "href",
        LIVE + path,
      );
    }
    await expect(page.getByText("The results of a query.")).toBeVisible();
    // it does not stay for the next page
    await page.getByRole("link", { name: "Ask your AI assistant" }).click();
    await expect(page).toHaveURL("/about/assistants");
    await expectEvents(page, "page_view").toHaveLength(2);
    const views = (await all(page)).filter(({ name }) => name === "page_view");
    expect(views[1].page_location).toBe(`${baseURL}/about/assistants`);
  });
});

test.describe("Clicks", () => {
  test("on the tabs and More", async ({ page }) => {
    await isPhone(page);
    await ready(page, "/about");
    await tabs(page).getByRole("link", { name: "Items" }).click();
    await expect(page).toHaveURL("/items");
    await tabs(page).locator("summary").click();
    await tabs(page).getByRole("link", { name: "Upload", exact: true }).click();
    await expect(page).toHaveURL("/upload");
    await page.getByRole("banner").getByRole("link").first().click();
    await expect(page).toHaveURL("/");
    expect(await events(page, "ui_click")).toEqual([
      { page_route: "/about", area: "tabs", target: "items" },
      { page_route: "/items", area: "tabs", target: "more" },
      { page_route: "/items", area: "more", target: "upload" },
      { page_route: "/upload", area: "bar", target: "home" },
    ]);
  });

  test("on the menu bar and the footer", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await ready(page, "/items");
    await page.evaluate(() =>
      addEventListener("click", (event) => event.preventDefault()),
    );
    const menu = page.locator(".navbar");
    await page
      .locator("footer")
      .getByRole("link", { name: "MapleLegends" })
      .click();
    await menu.getByRole("link", { name: "Explore" }).click();
    await expect(page).toHaveURL("/explore");
    // to the same page, from two places
    await page.getByRole("link", { name: "Ask your AI assistant" }).click();
    await expect(page).toHaveURL("/about/assistants");
    for (const copy of await page.getByRole("button", { name: "Copy" }).all())
      await copy.click();
    await page.getByRole("link", { name: "AI assistants" }).click();
    expect(await events(page, "ui_click")).toEqual([
      { page_route: "/items", area: "footer", target: "legends.ml" },
      { page_route: "/items", area: "menu", target: "explore" },
      { page_route: "/explore", area: "page", target: "assistants" },
      { page_route: "/about/assistants", area: "page", target: "copy_address" },
      { page_route: "/about/assistants", area: "page", target: "copy_command" },
      { page_route: "/about/assistants", area: "footer", target: "assistants" },
    ]);
  });

  test("on the orders and links of Items", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await ready(page, "/items");
    await page.getByRole("link", { name: "Newest first" }).click();
    await expect(page).toHaveURL(/sort=search_item_timestamp/);
    await page.getByRole("link", { name: "median" }).click();
    await expect(page).toHaveURL(/sort=p50/);
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(/page=2/);
    await page.getByRole("link", { name: "upload owl searches" }).click();
    await expect(page).toHaveURL("/upload");
    const clicks = await events(page, "ui_click");
    expect(clicks.map(({ target }) => target)).toEqual([
      "order_newest",
      "sort_p50",
      "page_number",
      "upload",
    ]);
    expect(new Set(clicks.map(({ area }) => area))).toEqual(new Set(["page"]));
  });

  test("on the two links that ask for an upload", async ({ page }) => {
    await page.goto("/items");
    const href = await page.locator("tbody a").first().getAttribute("href");
    for (const [name, target] of [
      ["Upload a screenshot", "ask_upload"],
      ["learn how", "ask_learn_how"],
    ]) {
      // the prices of nonprod are old
      await ready(page, href);
      await page.getByRole("link", { name }).click();
      await expect(page).toHaveURL(/\/upload/);
      expect(await events(page, "ui_click")).toEqual([
        { page_route: "/items/[slug]", area: "page", target },
      ]);
    }
  });

  test("on the link from an item back to the list", async ({ page }) => {
    await page.goto("/items");
    const href = await page.locator("tbody a").first().getAttribute("href");
    await ready(page, href);
    await page.locator("main").getByRole("link", { name: "Items" }).click();
    await expect(page).toHaveURL("/items");
    expect(await events(page, "ui_click")).toEqual([
      { page_route: "/items/[slug]", area: "page", target: "items" },
    ]);
  });

  test("on Settings of Home, with its old name", async ({ page }) => {
    await ready(page, "/");
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.locator("#guide-settings")).toBeVisible();
    expect(await events(page, "ui_click")).toEqual([
      { page_route: "/", area: "page", target: "filters" },
    ]);
  });

  test("on an item of Home, once", async ({ page }) => {
    await ready(page, "/");
    const row = page.locator(".guide [data-item]").first();
    const name = await row.getAttribute("data-item");
    await row.locator("td").nth(1).click();
    await expect(page).toHaveURL(/\/items\/./);
    const item = page.url().split("/").pop();
    expect(name).toBeTruthy();
    expect(await events(page, "ui_click")).toEqual([
      { page_route: "/", area: "page", target: "item", item },
    ]);
  });
});

test.describe("Searches", () => {
  test("on Items count once, with the item that is opened", async ({
    page,
  }) => {
    await ready(page, "/items");
    const field = page.getByRole("searchbox", { name: "Search items" });
    await field.pressSequentially("glove", { delay: 400 });
    await expect(page.getByRole("status").first()).toContainText('"glove"');
    const text = await page.getByRole("status").first().innerText();
    await expectEvents(page, "search").toEqual([
      { page_route: "/items", search_term: "glove", results: parseInt(text) },
    ]);
    await page.locator("tbody a").first().click();
    await expect(page).toHaveURL(/\/items\/./);
    const item = page.url().split("/").pop();
    expect(await events(page, "ui_click")).toEqual([
      {
        page_route: "/items",
        area: "page",
        target: "item",
        item,
        search_term: "glove",
      },
    ]);
    // the way back is not another search
    await page.goBack();
    await expect(page.locator("tbody a").first()).toBeVisible();
    await page.waitForTimeout(2000);
    expect(await events(page, "search")).toHaveLength(1);
  });

  test("without results, and with a key", async ({ page }) => {
    await ready(page, "/items");
    const field = page.getByRole("searchbox", { name: "Search items" });
    await field.fill("qqqqzzzz");
    await expectEvents(page, "search").toEqual([
      { page_route: "/items", search_term: "qqqqzzzz", results: 0 },
    ]);
    await field.fill(`x ${"aB3-".repeat(11)}`);
    await expectEvents(page, "search").toHaveLength(2);
    expect((await events(page, "search"))[1].search_term).toBe("x (removed)");
    expect(JSON.stringify(await all(page))).not.toContain("aB3-");
  });

  test("on Home", async ({ page }) => {
    await ready(page, "/");
    await expect(page.locator(".guide [data-item]").first()).toBeVisible();
    await page.getByRole("searchbox", { name: "Search items" }).fill("glove");
    await expectEvents(page, "search").toEqual([
      { page_route: "/", search_term: "glove", results: expect.any(Number) },
    ]);
  });

  test("in the bar of a phone, with the keyboard", async ({ page }) => {
    await isPhone(page);
    await ready(page, "/about");
    const field = page.getByRole("combobox", { name: "Go to an item" });
    await field.fill("glove");
    await expect(page.getByRole("option").first()).toBeVisible();
    await field.press("ArrowDown");
    await field.press("Enter");
    await expect(page).toHaveURL(/\/items\/./);
    const item = page.url().split("/").pop();
    const search = { page_route: "/about", search_term: "glove" };
    expect(await events(page, "search")).toEqual([{ ...search, results: 6 }]);
    expect(await events(page, "ui_click")).toEqual([
      { ...search, area: "suggestions", target: "item", item },
    ]);
  });

  test("that go on to Items count once", async ({ page }) => {
    await isPhone(page);
    await ready(page, "/about");
    const field = page.getByRole("combobox", { name: "Go to an item" });
    await field.fill("glove");
    await expect(page.getByRole("option").first()).toBeVisible();
    await field.press("Enter");
    await expect(page).toHaveURL("/items?q=glove");
    await page.waitForTimeout(2000);
    expect(await events(page, "search")).toHaveLength(1);
  });
});

test.describe("Reading", () => {
  test("counts each depth once for each page", async ({ page }) => {
    await isPhone(page);
    await ready(page, "/items");
    // like after going back
    await scrollPage(page, 1e6, false);
    await page.waitForTimeout(1200);
    expect(await events(page, "read_depth")).toEqual([]);
    await scrollPage(page, 0, false);
    await page.waitForTimeout(300);
    await scrollPage(page, 1e6);
    const depths = async () =>
      (await events(page, "read_depth")).map(
        ({ page_route, percent }) => `${page_route} ${percent}`,
      );
    const complete = (path) => [25, 50, 75, 90].map((p) => `${path} ${p}`);
    await expect.poll(depths).toEqual(complete("/items"));
    expect(await events(page, "rows_seen")).toEqual([
      { page_route: "/items", rows: 10 },
      { page_route: "/items", rows: 20 },
    ]);
    await scrollPage(page, 0);
    await scrollPage(page, 1e6);
    await page.waitForTimeout(1200);
    expect(await depths()).toHaveLength(4);

    // a page after a click counts from the start
    await tabs(page).locator("summary").click();
    await tabs(page).getByRole("link", { name: "About" }).click();
    await expect(page.locator("h1")).toHaveText("About OwlRepo");
    await page.waitForTimeout(1200);
    expect(await depths()).toHaveLength(4);
    await scrollPage(page, 1e6);
    // also when people leave at once
    await page.waitForTimeout(100);
    await tabs(page).getByRole("link", { name: "Home" }).click();
    await expect(page).toHaveURL("/");
    await page.waitForTimeout(1200);
    expect(await depths()).toEqual([
      ...complete("/items"),
      ...complete("/about"),
    ]);
  });

  test("does not count a part of a page as deep", async ({ page }) => {
    await isPhone(page);
    await ready(page, "/items");
    await scrollPage(page, 300);
    await expectEvents(page, "read_depth").not.toEqual([]);
    await page.waitForTimeout(700);
    const percents = (await events(page, "read_depth")).map((e) => e.percent);
    expect(Math.max(...percents)).toBeLessThan(90);
  });

  test("does not count short pages", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 4000 });
    await ready(page, "/items");
    await scrollPage(page, 1e6);
    await page.waitForTimeout(1200);
    expect(await events(page, "read_depth")).toEqual([]);
  });

  test("waits for the data of the page", async ({ page }) => {
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route("**/api/v2/pages/home", async (route) => {
      await held;
      await route.continue();
    });
    await isPhone(page);
    await ready(page, "/");
    // the end of the page without the prices
    await scrollPage(page, 1e6);
    await page.waitForTimeout(1500);
    expect(await events(page, "read_depth")).toEqual([]);
    release();
    await expect(page.locator(".guide [data-item]").first()).toBeVisible();
    await page.waitForTimeout(2000);
    const percents = (await events(page, "read_depth")).map((e) => e.percent);
    expect(percents).not.toContain(75);
  });
});

test.describe("Other events", () => {
  test("say what could not be loaded", async ({ page }) => {
    await page.route("**/api/v2/pages/home", (route) =>
      route.fulfill({ status: 502, json: { error: "secret" } }),
    );
    await ready(page, "/");
    await expectEvents(page, "load_error").toEqual([
      { page_route: "/", what: "The prices" },
    ]);
    await page.goto("/nothing-here");
    await expectEvents(page, "load_error").toEqual([
      { page_route: "none", what: "Page 404" },
    ]);
  });

  test("have the unusual prices and the look of the chart", async ({
    page,
  }) => {
    await ready(page, "/items");
    await page.locator("tbody a").first().click();
    await page.getByLabel("Hide unusual prices").uncheck();
    await page.getByRole("button", { name: "Box", exact: true }).click();
    expect(await events(page, "setting")).toEqual([
      { page_route: "/items/[slug]", setting: "hide_unusual", value: "false" },
    ]);
    expect((await events(page, "ui_click")).at(-1)).toEqual({
      page_route: "/items/[slug]",
      area: "page",
      target: "chart_box",
    });
  });

  test("have a query, without its text", async ({ page }) => {
    await ready(page, "/explore");
    await page.getByRole("link", { name: "Uploads per month" }).click();
    const template = {
      page_route: "/explore",
      kind: "template",
      result: "ok",
    };
    await expectEvents(page, "run_query").toEqual([template]);
    await page.getByRole("button", { name: "Write your own query" }).click();
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText("SELECT 1");
    await page.getByRole("button", { name: /Run \(/ }).click();
    await expectEvents(page, "run_query").toEqual([
      template,
      { ...template, kind: "own" },
    ]);
    expect(
      (await events(page, "ui_click")).map(({ target }) => target),
    ).toContain("uploads");
    expect(JSON.stringify(await all(page))).not.toContain("SELECT");
  });
});

test.describe("Google", () => {
  test("is not asked by any other site", async ({ page }) => {
    const asked = [];
    page.on("request", (request) => {
      if (isGoogle(new URL(request.url()))) asked.push(request.url());
    });
    await ready(page, "/");
    // it would load one second after the page
    await page.waitForLoadState("load");
    await page.waitForTimeout(2000);
    await expectEvents(page, "page_view").toHaveLength(1);
    expect(asked).toEqual([]);
  });

  test("is asked by the live site, and gets all events", async ({
    page,
    baseURL,
  }) => {
    const asked = await serveLive(page, baseURL, (route) =>
      route.fulfill({ contentType: "text/javascript", body: "" }),
    );
    await ready(page, `${LIVE}/items`);
    await expect.poll(() => asked).toHaveLength(1);
    const calls = await page.evaluate(() =>
      window.dataLayer.map((call) => [call[0], call[1]]),
    );
    expect(calls.map(([type]) => type)).toEqual([
      "js",
      "config",
      "set",
      "event",
    ]);
    // Google would count the first page twice
    expect(
      await page.evaluate(() => window.dataLayer[1][2].send_page_view),
    ).toBe(false);
  });

  test("can be blocked", async ({ page, baseURL }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const asked = await serveLive(page, baseURL);
    await ready(page, `${LIVE}/items`);
    await expect.poll(() => asked).toHaveLength(1);
    await page.getByRole("searchbox", { name: "Search items" }).fill("glove");
    await expect(page).toHaveURL(`${LIVE}/items?q=glove`);
    await scrollPage(page, 1e6);
    await page.locator("tbody a").first().click();
    await expect(page).toHaveURL(/\/items\/./);
    await expect(page.locator("h1")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
