import { test, expect } from "@playwright/test";

test.describe("About page", () => {
  test("shows the box plot of the example without a jump", async ({ page }) => {
    await page.goto("/about", { waitUntil: "commit" });
    await expect(page.locator("h1")).toHaveText("About OwlRepo");
    const next = page.getByRole("heading", { name: "More questions" });
    await expect(page.locator(".js-plotly-plot")).toHaveCount(0);
    const { y } = await next.boundingBox();
    await expect(page.getByRole("img", { name: /^Median/ })).toBeVisible();
    await expect(page.locator(".js-plotly-plot .box").first()).toBeAttached();
    expect((await next.boundingBox()).y).toBeCloseTo(y, 0);
  });

  test("answers questions when they are opened", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByText("just owl it")).toBeVisible();
    const link = page.getByRole("link", { name: "starter notebook" });
    await expect(link).toBeHidden();
    await page.getByText("Can I use the data myself?").click();
    await expect(link).toBeVisible();
  });

  test("ends with the links", async ({ page }) => {
    await page.goto("/about");
    await expect(page.locator("main ul").last().locator("li")).toHaveText([
      "Forum thread",
      "Contact geospiza",
      "Desktop client for Windows",
      "Source code on GitHub",
      "Version history",
    ]);
  });
});
