import { test, expect } from "@playwright/test";

const PAGES = [
  ["Items", "/items"],
  ["Explore", "/explore"],
  ["Upload", "/upload"],
  ["Your uploads", "/personal"],
  ["About", "/about"],
];

// smaller screens have tabs, see phone-navigation.spec.js
for (const isDesktopApp of [false, true]) {
  const names = PAGES.map(([name]) => name).concat("MapleLegends");
  if (isDesktopApp) names.unshift("Screenshots");

  test(`the menu${isDesktopApp ? " of the desktop app" : ""} fits in one line`, async ({
    page,
  }) => {
    if (isDesktopApp)
      await page.addInitScript(() => (window.__TAURI__ = { tauri: {} }));
    for (const width of [768, 992, 1200, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      // the bold name of the open page is wide
      await page.goto("/personal", { waitUntil: "networkidle" });
      const links = page.locator("nav.navbar .nav-link");
      await expect(links).toHaveText(names);
      const boxes = await Promise.all(
        (await links.all()).map((link) => link.boundingBox()),
      );
      expect(new Set(boxes.map(({ y }) => Math.round(y))).size).toBe(1);
      expect(boxes[0].x).toBeGreaterThanOrEqual(0);
      const last = boxes.at(-1);
      expect(last.x + last.width).toBeLessThanOrEqual(width);
    }
  });
}

test("the menu opens all pages, and marks the open one", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const menu = page.locator("nav.navbar");
  for (const [name, path] of PAGES) {
    await menu.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(path);
    await expect(menu.locator("[aria-current=page]")).toHaveText(name);
  }
});
