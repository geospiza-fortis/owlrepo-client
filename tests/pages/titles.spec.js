import { test, expect } from "@playwright/test";

const NAME = "Dark Scroll for One-Handed Sword for Magic Attack 30%";
const back = (page) =>
  page.locator("main").getByRole("link", { name: "Items", exact: true });
const heading = (page) => page.locator("h1");
const items = (page) => page.locator("tbody a[href^='/items/']");
const load = (page, path) => page.goto(path, { waitUntil: "networkidle" });

for (const [path, name, title = name] of [
  ["/", "MapleLegends prices", "MapleLegends Price Guide"],
  ["/items", "Items"],
  ["/upload", "Upload"],
  ["/charts", "Charts"],
  ["/explore", "SQL Explorer"],
  ["/recommendation", "Recommendation"],
  ["/personal", "Personal"],
  ["/sign", "Sign and Verify"],
  ["/about", "About"],
  ["/version", "Version"],
  ["/screenshots", "Screenshots"],
  ["/this-page-does-not-exist", "404"],
]) {
  test(`${path} has one heading, and its name first in the tab`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page).toHaveTitle(`${title} | OwlRepo`);
    await expect(heading(page)).toHaveCount(1);
    await expect(heading(page)).toContainText(name);
    // the name of the site is in another tag for previews of links
    for (const tag of ["property='og:title'", "name='twitter:title'"])
      for (const meta of await page.locator(`meta[${tag}]`).all())
        await expect(meta).toHaveAttribute("content", title);
  });
}

test("an item has one heading, and its name first in the tab", async ({
  page,
}) => {
  await page.goto("/items");
  const name = await items(page).first().innerText();
  await page.goto(await items(page).first().getAttribute("href"));
  await expect(page).toHaveTitle(`${name} | OwlRepo`);
  await expect(heading(page)).toHaveCount(1);
  await expect(heading(page)).toHaveText(name);
  // opened directly, there is no search to go back to
  await expect(back(page)).toHaveAttribute("href", "/items");
});

for (const query of [
  "?q=scroll&sort=search_item_timestamp&dir=desc&page=2",
  "?q=scroll",
  "",
]) {
  test(`goes back from an item to /items${query}`, async ({ page }) => {
    const list = `/items${query}`;
    await load(page, list);
    const names = await items(page).allInnerTexts();
    await items(page).first().click();
    await expect(heading(page)).toHaveText(names[0]);
    await expect(back(page)).toHaveAttribute("href", list);

    // a listing in between
    await page.getByRole("link", { name: "view" }).first().click();
    await expect(page).toHaveURL(/\/listing\//);
    await page.goBack();
    await expect(heading(page)).toHaveText(names[0]);
    await expect(back(page)).toHaveAttribute("href", list);

    await page.reload({ waitUntil: "networkidle" });
    await expect(back(page)).toHaveAttribute("href", list);

    await back(page).click();
    await expect(page).toHaveURL(list);
    await expect(items(page)).toHaveText(names);
  });
}

for (const width of [320, 390, 576, 768, 1024]) {
  test(`a long name fits next to the link at ${width} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/items");
    await load(page, await items(page).first().getAttribute("href"));
    await heading(page).evaluate((e, name) => (e.textContent = name), NAME);
    const link = await back(page).boundingBox();
    const name = await heading(page).boundingBox();
    expect(link.x).toBeGreaterThanOrEqual(0);
    expect(name.x).toBeGreaterThanOrEqual(link.x + link.width);
    expect(name.x + name.width).toBeLessThanOrEqual(width);
    // fingers need this size
    if (width < 576) expect(link.height).toBeGreaterThanOrEqual(44);
    // what comes next is below both
    const next = await page.locator(".title + *").boundingBox();
    expect(next.y).toBeGreaterThanOrEqual(name.y + name.height);
    expect(next.y).toBeGreaterThanOrEqual(link.y + link.height);
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    expect(extra).toBeLessThanOrEqual(0);
  });
}

test("Home, Items and an item start at the same height on a computer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/items");
  const item = await items(page).first().getAttribute("href");
  const nav = page.locator("nav.navbar");
  for (const path of ["/", "/items", item]) {
    await load(page, path);
    const start = await page.locator(".page-top").evaluate((e) => {
      const { paddingTop } = getComputedStyle(e);
      return e.getBoundingClientRect().top + parseFloat(paddingTop);
    });
    const { y, height } = await nav.boundingBox();
    expect(start - y - height).toBeCloseTo(12, 0);
  }
});

for (const { device, ...viewport } of [
  { device: "a phone", width: 390, height: 844 },
  { device: "a computer", width: 1280, height: 800 },
]) {
  test(`the title of an item does not move while it loads on ${device}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/items");
    const href = await items(page).first().getAttribute("href");
    await page.addInitScript(() => {
      window.shift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.shift += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await load(page, href);
    await expect(page.locator(".js-plotly-plot").first()).toBeVisible();
    expect(await page.evaluate(() => window.shift)).toBeLessThan(0.01);
  });
}
