import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { calculateJwkThumbprint, generalVerify, importJWK } from "jose";

test.describe("Upload page", () => {
  test("renders heading", async ({ page }) => {
    await page.goto("/upload");
    await expect(page).toHaveTitle("OwlRepo | Upload");
    await expect(page.locator("h1")).toHaveText("Upload Owls");
  });

  test("shows top uploaders section", async ({ page }) => {
    await page.goto("/upload");
    await expect(
      page.getByRole("heading", { name: "Top Uploaders" }),
    ).toBeVisible({
      timeout: 30_000,
    });
  });

  test("shows recent uploads section", async ({ page }) => {
    await page.goto("/upload");
    await expect(
      page.getByRole("heading", { name: "Recent Uploads" }),
    ).toBeVisible({
      timeout: 30_000,
    });
  });

  test("rejects files that are not screenshots", async ({ page }) => {
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await page.setInputFiles("#fileInput", {
      name: "not-a-screenshot.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
    await expect(page.getByText("Bad filename")).toBeVisible();
  });

  test("crops, signs and uploads a screenshot", async ({ page }) => {
    // a window of the game that only has the header of the search results
    const source = fs.readFileSync("src/lib/image.ts", "utf8");
    const header = source.match(/data:image\/png;base64,[^"]+/)[0];
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await page.evaluate(async (header) => {
      const image = new Image();
      image.src = header;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 600;
      const context = canvas.getContext("2d");
      context.fillRect(0, 0, 800, 600);
      context.drawImage(image, 182, 131);
      // continue the last line, since an edge would look different
      context.drawImage(image, 0, 24, 435, 1, 182, 156, 435, 355);
      return canvas.toDataURL("image/png").split(",")[1];
    }, header);

    let token;
    await page.route("**/api/v1/token", (route) => {
      token = route.request().postDataJSON();
      return route.fulfill({ json: { access_token: "secret" } });
    });
    let upload;
    await page.route("**/api/v1/upload", (route) => {
      upload = route.request();
      return route.fulfill({ json: { task_id: "new-task" } });
    });

    const name = "MapleLegends_01-12-2026_10-00-00.png";
    await page.setInputFiles("#fileInput", {
      name,
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
    const cropped = page.locator(`img[alt="${name}"]`);
    await expect(cropped).toBeVisible();
    expect(
      await cropped.evaluate((img) => [img.naturalWidth, img.naturalHeight]),
    ).toEqual([435, 380]);

    await page.locator("#upload-button").click();
    await expect(page.locator("#last-upload a")).toHaveAttribute(
      "href",
      "/listing/new-task",
    );
    // the server checks this signature with the public key
    const { payload } = await generalVerify(
      token.signed_data,
      await importJWK(token.public_key, "ES256"),
    );
    const signed = JSON.parse(new TextDecoder().decode(payload));
    expect(signed.thumbprint).toBe(
      await calculateJwkThumbprint(token.public_key),
    );
    expect(token.public_key.d, "the private key stays here").toBeUndefined();
    expect(upload.headers().authorization).toBe("Bearer secret");
    expect(upload.postData()).toContain(`filename="${name}"`);
  });
});
