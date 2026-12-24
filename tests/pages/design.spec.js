import { test, expect } from "@playwright/test";

// what all pages have in common

test("everything that has the focus of the keyboard has an outline", async ({
  page,
}) => {
  for (const [path, selector] of [
    ["/upload", "main button:enabled"],
    ["/items", "main input"],
    ["/charts", "main select"],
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
