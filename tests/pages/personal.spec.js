import { test, expect } from "@playwright/test";

test.describe("Your uploads", () => {
  test("renders heading and description", async ({ page }) => {
    await page.goto("/personal");
    await expect(page).toHaveTitle("Your uploads | OwlRepo");
    await expect(page.locator("h1")).toHaveText("Your uploads");
    await expect(page.getByText("personal history with OwlRepo")).toBeVisible();
  });

  test("signs and verifies a message, below a fold", async ({ page }) => {
    await page.goto("/personal", { waitUntil: "networkidle" });
    await expect(page.getByText("public key thumbprint")).toHaveCount(0);
    const message = page.getByLabel("Message", { exact: true });
    await expect(message).toHaveCount(0);
    await page.getByRole("button", { name: "Advanced" }).click();
    await expect(page.getByText("public key thumbprint")).toBeVisible();
    await message.fill("a test");
    const signed = page.getByLabel("Signed Message");
    await expect(signed.first()).toHaveValue(/signatures/);
    await signed.last().fill(await signed.first().inputValue());
    await expect(page.getByLabel("Verified Message")).toHaveValue("a test");
  });

  test("replaces /sign, and opens that part", async ({ page, request }) => {
    const answer = await request.get("/sign", { maxRedirects: 0 });
    expect(answer.status()).toBe(302);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/sign");
    await expect(page).toHaveURL("/personal#sign");
    await expect(page.getByLabel("Message", { exact: true })).toBeInViewport();
  });

  test("does not link to the removed curation page", async ({ page }) => {
    for (const path of ["/personal", "/items"]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      await expect(page.locator("a[href='/curate']")).toHaveCount(0);
    }
  });

  test("shows the time of an upload", async ({ page }) => {
    await page.goto("/personal", { waitUntil: "networkidle" });
    // the site keeps the uploads in this database
    await page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const open = indexedDB.open("localforage");
          open.onerror = reject;
          open.onsuccess = () => {
            const store = open.result
              .transaction("keyvaluepairs", "readwrite")
              .objectStore("keyvaluepairs");
            const put = store.put(
              [{ task_id: "a", timestamp: "2026-12-01T09:47:00" }],
              "personal-uploads",
            );
            put.onsuccess = resolve;
            put.onerror = reject;
          };
        }),
    );
    await page.reload();
    await expect(page.locator(".tabulator-row")).toContainText(
      "2026-12-01 09:47",
    );
  });
});
