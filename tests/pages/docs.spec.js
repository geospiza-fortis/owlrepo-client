import { test, expect } from "@playwright/test";

// the texts in src/lib/docs are written in Markdown
for (const [path, link] of [
  ["/", "forum post"],
  ["/about", "forum post"],
  ["/upload", "Github releases page"],
]) {
  test(`${path} shows formatted texts`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("link", { name: link }).first()).toBeVisible();
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/\]\(http|\]\[\w+\]|^#+ /m);
  });
}
