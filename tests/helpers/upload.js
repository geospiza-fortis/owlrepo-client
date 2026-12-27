import fs from "node:fs";

export const NAMES = [1, 2, 3, 4].map(
  (i) => `MapleLegends_01-12-2026_10-00-0${i}.png`,
);
export const file = (name, buffer) => ({ name, mimeType: "image/png", buffer });

/** A window of the game that only has the header of the search results. */
export async function makeScreenshot(page) {
  const source = fs.readFileSync("src/lib/image.ts", "utf8");
  const header = source.match(/data:image\/png;base64,[^"]+/)[0];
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
  return Buffer.from(png, "base64");
}

/** Answer an upload like the backend would, or not at all. */
export async function answerUploads(page, response) {
  await page.route("**/api/v1/token", (route) =>
    route.fulfill({ json: { access_token: "secret" } }),
  );
  await page.route("**/api/v1/upload", (route) =>
    response ? route.fulfill(response) : route.abort(),
  );
}
