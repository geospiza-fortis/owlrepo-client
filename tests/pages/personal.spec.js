import { test, expect } from "@playwright/test";

test.describe("Personal page", () => {
  test("renders heading and description", async ({ page }) => {
    await page.goto("/personal");
    await expect(page).toHaveTitle("OwlRepo | Personal");
    await expect(page.locator("h1")).toHaveText("Personal Statistics");
    await expect(page.getByText("personal history with OwlRepo")).toBeVisible();
  });

  test("shows upload history section", async ({ page }) => {
    await page.goto("/personal");
    await expect(page.getByText("Upload History")).toBeVisible({
      timeout: 30_000,
    });
  });

  test("does not link to the removed curation page", async ({ page }) => {
    for (const path of ["/personal", "/summary"]) {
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
