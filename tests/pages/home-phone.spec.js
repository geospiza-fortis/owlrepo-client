import { test, expect } from "@playwright/test";

const settings = (page) => page.getByRole("button", { name: "Settings" });
const sliders = (page) => page.locator('input[type="range"]');

test.describe("Home on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the line about the settings follows them", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const line = page.locator("main .controls");
    await expect(line).toContainText(
      /\d+ shown · \d+ hidden\s+500k filter ·\s+median/,
    );
    await settings(page).click();
    await sliders(page).nth(0).fill("7");
    await sliders(page).nth(1).fill("100000");
    await page.locator("main select").selectOption("mean");
    await expect(line).toContainText(
      /100k filter ·\s+average · italics: over 7 days/,
    );
    await page.waitForTimeout(300);
    await page.reload({ waitUntil: "networkidle" });
    await expect(line).toContainText(
      /100k filter ·\s+average · italics: over 7 days/,
    );
    await expect(sliders(page).first()).toBeHidden();
    await settings(page).click();
    await expect(sliders(page).nth(0)).toHaveValue("7");
    await sliders(page).nth(1).fill("0");
    await expect(line).toContainText(/All \d+ items\s+average/);
  });

  test("starts with the prices and does not jump", async ({ page }) => {
    await page.addInitScript(() => {
      window.shift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.shift += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/", { waitUntil: "networkidle" });
    const card = page.locator(".guide .card").first();
    await expect(card).toBeVisible();
    expect((await card.boundingBox()).y).toBeLessThan(200);
    expect(await page.evaluate(() => window.shift)).toBeLessThan(0.1);
  });

  test("nothing wraps above the prices", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const checkHeights = async () => {
      const line = page.locator("main .controls");
      const tall = await line
        .locator("[role=status], .details:not(:has(button)), button")
        .evaluateAll((all) =>
          all
            .filter((e) => {
              const range = document.createRange();
              range.selectNodeContents(e);
              return range.getBoundingClientRect().height > 30;
            })
            .map((e) => e.textContent),
        );
      expect(tall).toEqual([]);
    };
    await checkHeights();
    await page.getByRole("button", { name: "Show all" }).click();
    await checkHeights();
    for (const text of ["glove att", "zzzzqqq"]) {
      await page.locator("#search-box").fill(text);
      await checkHeights();
    }
  });

  test("the links go to the cards", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const links = page.getByRole("navigation", { name: "Cards" });
    for (const [link, title] of [
      ["Ores", "Ores"],
      ["60%", "60% Scrolls"],
    ]) {
      await links.getByRole("link", { name: link }).click();
      // below the bar, also when it stays
      await expect
        .poll(async () => {
          const heading = page.getByRole("heading", { name: title });
          return Math.round((await heading.boundingBox()).y / 10);
        })
        .toBe(7);
    }
  });
});

for (const width of [320, 360, 576, 768, 992, 1280]) {
  test(`Home shows all of the row above the prices at ${width} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const details = page.locator("main .details");
    await expect(details).toContainText("italics: over 28 days old");
    // the longest choice
    await settings(page).click();
    await page.locator("main select").selectOption("p75");
    await settings(page).click();
    const parts = [
      page.locator("main [role=status]"),
      details,
      page.getByRole("button", { name: "Show all" }),
      settings(page),
    ];
    const boxes = [];
    for (const part of parts) {
      await expect(part).toBeVisible();
      expect(
        await part.evaluate(
          (e) => e.scrollWidth <= e.clientWidth + 1 || !e.clientWidth,
        ),
      ).toBe(true);
      const { x, y, width: w, height: h } = await part.boundingBox();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(width);
      boxes.push({ x, y, right: x + w, bottom: y + h });
    }
    for (const [i, a] of boxes.entries())
      for (const b of boxes.slice(i + 1))
        expect(
          a.right <= b.x ||
            b.right <= a.x ||
            a.bottom <= b.y ||
            b.bottom <= a.y,
        ).toBe(true);
  });
}

for (const { device, width } of [
  { device: "a phone", width: 390 },
  { device: "a computer", width: 1280 },
]) {
  test(`Settings open and close with the keyboard on ${device}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const button = settings(page);
    const panel = page.locator(
      `[id="${await button.getAttribute("aria-controls")}"]`,
    );
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toBeHidden();
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(panel.locator("input, select")).toHaveCount(3);
    await expect(sliders(page).first()).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(sliders(page).first()).toBeFocused();
    await button.click();
    await expect(panel).toBeHidden();
  });

  test(`Home says that a search found nothing on ${device}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const message = page.getByText(/^No matches in \d+ items$/);
    const field = page.locator("#search-box");
    const count = await page.locator("main [role=status]").innerText();
    await expect(message).toHaveCount(0);
    await field.fill("zzzzqqq");
    await expect(message).toBeVisible();
    await page
      .locator("main .details")
      .getByRole("button", { name: "Clear the search" })
      .click();
    await expect(message).toHaveCount(0);
    await expect(field).toHaveValue("");
    await expect(field).toBeFocused();
    await expect(page.locator("main [role=status]")).toHaveText(count);
  });
}

test("the cards of Home are the level below the title", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const card = page.getByRole("heading", { level: 2, name: "60% Scrolls" });
  await expect(card.first()).toHaveCSS("font-size", "20px");
  await expect(card.first()).toHaveCSS("margin-top", "0px");
  await expect(card.first()).toHaveCSS("margin-bottom", "8px");
});

test("Home does not jump with a saved price filter", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    window.shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.shift += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/");
  const rows = page.locator(".guide [data-item]");
  await expect(rows.first()).toBeVisible();
  const before = await rows.count();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator('input[type="range"]').nth(1).fill("50000");
  await expect.poll(() => rows.count()).toBeGreaterThan(before);

  await page.reload();
  await expect.poll(() => rows.count()).toBeGreaterThan(before);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.shift)).toBeLessThan(0.1);
});

for (const width of [768, 1024, 1280])
  test(`the search stays in its place at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/", { waitUntil: "networkidle" });
    const field = page.locator("#search-box");
    const place = await field.boundingBox();
    expect(place.width).toBe(width < 1200 ? 280 : 360);
    const card = await page.locator(".guide .card").first().boundingBox();
    expect(place.x).toBe(card.x);
    await page.getByRole("button", { name: "Show all" }).click();
    expect(await field.boundingBox()).toEqual(place);
    for (const text of ["glove att", "chaos", "zzzzqqq"]) {
      await field.fill(text);
      await expect(page.locator("main [role=status]")).toContainText("match");
      expect(await field.boundingBox()).toEqual(place);
    }
  });
