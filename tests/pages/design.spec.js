import { test, expect } from "@playwright/test";

// what all pages have in common

test("everything that has the focus of the keyboard has an outline", async ({
  page,
}) => {
  for (const [path, selector] of [
    ["/upload", "main button:visible:enabled"],
    ["/items", "main input"],
    ["/explore", "main button"],
    ["/items", "main a"],
  ]) {
    await page.goto(path, { waitUntil: "networkidle" });
    const element = page.locator(selector).first();
    await element.focus();
    // the browser only shows the focus after a key
    await page.keyboard.press("Shift");
    await expect(element).toHaveCSS("outline-style", "solid");
    await expect(element).toHaveCSS("outline-width", "2px");
  }
});

test("a menu closes with Escape, and when the focus leaves it", async ({
  page,
}) => {
  await page.goto("/explore", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Write your own query" }).click();
  const button = page.getByRole("button", { name: "Examples" });
  const options = page.locator(".dropdown-menu.show .dropdown-item");
  await expect(button).toBeVisible();
  await expect(async () => {
    await button.press("Enter");
    await expect(options.first()).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.keyboard.press("Tab");
  await expect(options.first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(options).toHaveCount(0);
  await expect(button).toBeFocused();

  await page.keyboard.press("Enter");
  await options.last().focus();
  await expect(options.last()).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(options).toHaveCount(0);
});

test("a button tells if copying failed", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("denied"));
  });
  await page.goto("/personal#sign", { waitUntil: "networkidle" });
  await page.locator("textarea").first().fill("hello");
  await page.getByRole("button", { name: /copy/i }).first().click();
  await expect(
    page.getByRole("button", { name: "Could not copy" }),
  ).toBeVisible();
});
