import { test, expect } from "@playwright/test";

// the texts in src/lib/docs are written in Markdown
test("/upload shows formatted texts", async ({ page }) => {
  await page.goto("/upload");
  // also in the closed questions
  const text = await page.locator("main").textContent();
  expect(text).toContain("Github releases page");
  expect(text).not.toMatch(/\]\(http|\]\[\w+\]|^#+ /m);
});
