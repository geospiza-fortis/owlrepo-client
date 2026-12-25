import { test, expect } from "@playwright/test";

// the menu is behind a button below 768 pixels
for (const width of [360, 390, 430, 767, 768, 992, 1280]) {
  test(`Charts and Explore are first in "Other" at ${width} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const other = page.getByRole("button", { name: "Other", exact: true });
    const options = page.locator(".dropdown-menu.show .dropdown-item");
    const open = async () => {
      if (width < 768)
        await page.getByRole("button", { name: "Toggle navigation" }).click();
      await other.click();
    };
    await open();
    await expect(options.nth(0)).toHaveText("Charts");
    await expect(options.nth(1)).toHaveText("Explore");
    for (const option of await options.all()) {
      const { x, width: size } = await option.boundingBox();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + size).toBeLessThanOrEqual(width);
    }
    await expect(other).not.toHaveClass(/active/);

    await options.nth(0).click();
    await expect(page).toHaveURL("/charts");
    await expect(options).toHaveCount(0);
    await open();
    await expect(other).toHaveClass(/active/);
    await expect(options.nth(0)).toHaveAttribute("aria-current", "page");
  });
}

test('"Other" works with the keyboard', async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "About", exact: true }).first().focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Other" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(
    page.locator(".dropdown-item", { hasText: "Explore" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/explore");
});
