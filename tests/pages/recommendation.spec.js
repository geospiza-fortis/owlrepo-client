import { test, expect } from "@playwright/test";

test.describe("Recommendation page", () => {
  test("renders heading", async ({ page }) => {
    await page.goto("/recommendation");
    await expect(page).toHaveTitle("OwlRepo | Recommendation");
    await expect(page.locator("h1")).toHaveText("Recommendations");
  });

  test("has range inputs for thresholds", async ({ page }) => {
    await page.goto("/recommendation");
    const rangeInputs = page.locator("input[type='range']");
    await expect(rangeInputs.first()).toBeVisible({ timeout: 30_000 });
    const count = await rangeInputs.count();
    expect(count).toBeGreaterThanOrEqual(3);
  });

  test("renders tabulator rows", async ({ page }) => {
    await page.goto("/recommendation");
    const rows = page.locator(".tabulator-row");
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);
  });

  test("shows last updated text", async ({ page }) => {
    await page.goto("/recommendation");
    await expect(page.getByText(/last (updated|modified)/i)).toBeVisible({
      timeout: 30_000,
    });
  });

  test("starts with useful values and keeps the ones of a visitor", async ({
    page,
  }) => {
    const sliders = page.locator("input[type='range']");
    const values = () =>
      sliders.evaluateAll((inputs) => inputs.map((input) => input.value));
    await page.goto("/recommendation");
    await expect(page.locator(".tabulator-row").first()).toBeVisible();
    expect(await values()).toEqual(["28", "8", "350000"]);

    await sliders.nth(0).fill("7");
    await sliders.nth(1).fill("12");
    await sliders.nth(2).fill("600000");
    await page.waitForTimeout(300);
    await page.reload();
    await expect.poll(values).toEqual(["7", "12", "600000"]);

    // the first value that most visitors have saved so far
    await sliders.nth(2).fill("510000");
    await page.waitForTimeout(300);
    await page.reload();
    await expect.poll(values).toEqual(["7", "12", "510000"]);
  });

  test("saves only numbers that it can use", async ({ page }) => {
    const numbers = page.locator("input[type='number']");
    const values = () =>
      numbers.evaluateAll((inputs) => inputs.map((input) => input.value));
    await page.goto("/recommendation");
    await expect(page.locator(".tabulator-row").first()).toBeVisible();
    const good = ["0", "12", "510000"];
    for (const [i, value] of good.entries()) await numbers.nth(i).fill(value);
    await page.waitForTimeout(300);
    for (const wrong of [
      ["", "", ""],
      ["-1", "0", "0"],
      ["29", "21", "2000000"],
    ]) {
      for (const [i, value] of wrong.entries())
        await numbers.nth(i).fill(value);
      await page.waitForTimeout(300);
      await page.reload();
      await expect.poll(values).toEqual(good);
    }
  });

  test("rounds a number for the slider, the text and the next visit", async ({
    page,
  }) => {
    await page.goto("/recommendation");
    await expect(page.locator(".tabulator-row").first()).toBeVisible();
    const price = page.locator("input[type='number']").nth(2);
    await price.fill("514000");
    const text = page.locator("p", { hasText: "mesos are sorted by value" });
    await expect(text).toContainText(/510,?000/);
    await expect(text).not.toContainText(/514,?000/);
    await expect(price).toHaveValue("514000");
    await price.blur();
    await expect(price).toHaveValue("510000");
    await page.waitForTimeout(300);
    await page.reload();
    await expect(price).toHaveValue("510000");
  });

  test("links to the page of an item", async ({ page }) => {
    await page.goto("/recommendation");
    const link = page.locator(".tabulator-row a").first();
    const name = await link.textContent();
    await link.click();
    await expect(page).toHaveURL(/\/items\/\w+/);
    await expect(page.locator("h1")).toHaveText(name);
  });

  test("opens the other values of a row on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    for (const path of ["/recommendation", "/summary"]) {
      await page.goto(path);
      const row = page.locator(".tabulator-row").first();
      const more = row.getByRole("button", { name: "More values" });
      const values = row.locator(".tabulator-responsive-collapse");
      await expect(more).toBeVisible();
      await expect(values).toBeHidden();
      await more.press("Enter");
      await expect(more).toHaveAttribute("aria-expanded", "true");
      await expect(more).toBeFocused();
      // the cell hides what is outside of it
      await expect(more).toHaveCSS("outline-offset", "-2px");
      await expect(values).toBeVisible();
      // the page scrolls, not the table
      const hidden = await page
        .locator(".tabulator-tableHolder")
        .first()
        .evaluate((holder) => holder.scrollHeight - holder.clientHeight);
      expect(hidden).toBe(0);
      await page.keyboard.press("Enter");
      await expect(values).toBeHidden();
    }
  });

  test("other pages open from a page with tables", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    for (const path of ["/summary", "/recommendation", "/charts"]) {
      await page.goto(path);
      await expect(page.locator(".tabulator-row").first()).toBeVisible();
      await page.getByRole("link", { name: "Items", exact: true }).click();
      await expect(page.locator("h1")).toHaveText("Items");
    }
    expect(errors).toEqual([]);
  });
});
