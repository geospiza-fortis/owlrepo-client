import { test, expect } from "@playwright/test";

// the texts in src/lib/docs are written in Markdown
test("/upload shows formatted texts", async ({ page }) => {
  await page.goto("/upload");
  await expect(
    page.getByRole("link", { name: "Github releases page" }).first(),
  ).toBeVisible();
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/\]\(http|\]\[\w+\]|^#+ /m);
});
