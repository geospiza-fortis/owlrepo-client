import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { calculateJwkThumbprint, generalVerify, importJWK } from "jose";

const NAMES = [1, 2, 3, 4].map(
  (i) => `MapleLegends_01-12-2026_10-00-0${i}.png`,
);
const file = (name, buffer) => ({ name, mimeType: "image/png", buffer });

/** A window of the game that only has the header of the search results. */
async function makeScreenshot(page) {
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

/** Answer an upload like the backend would. */
async function answerUploads(page, response) {
  await page.route("**/api/v1/token", (route) =>
    route.fulfill({ json: { access_token: "secret" } }),
  );
  await page.route("**/api/v1/upload", (route) => route.fulfill(response));
}

test.describe("Upload page", () => {
  test("renders heading", async ({ page }) => {
    await page.goto("/upload");
    await expect(page).toHaveTitle("Upload | OwlRepo");
    await expect(page.locator("h1")).toHaveText("Upload Owls");
  });

  test("has the instructions right below the drop area", async ({ page }) => {
    await page.goto("/upload", { waitUntil: "networkidle" });
    const area = await page.locator(".drop-area").boundingBox();
    const heading = page.getByRole("heading", { name: "Upload Instructions" });
    const { y } = await heading.boundingBox();
    expect(y - area.y - area.height).toBeLessThan(45);
  });

  test("answers questions when they are opened", async ({ page }) => {
    await page.goto("/upload");
    const link = page.getByRole("link", { name: "Github releases page" });
    await expect(link).toBeHidden();
    await page.getByText("Is there a desktop client?").click();
    await expect(link).toBeVisible();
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

  test("takes the names of old and new Macs", async ({ page }) => {
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await makeScreenshot(page);
    const names = ["Screen Shot", "Screenshot"].flatMap((start) => [
      `${start} 2026-12-01 at 9.05.00 AM.png`,
      `${start} 2026-12-01 at 10.05.00\u202fPM.png`,
      `${start} 2026-12-01 at 22.05.00.png`,
    ]);
    names.push(...names.map((name) => name.replace(/[ \u202f]/g, "_")));
    await page.setInputFiles(
      "#fileInput",
      [
        ...names,
        "Screenshot 2026-12-01 100500.png",
        "Screenshot 2026-13-01 at 10.05.00.png",
      ].map((name) => file(name, png)),
    );
    await expect(
      page.getByText(`${names.length} screenshots are ready`),
    ).toBeVisible();
    await expect(page.locator(".alert-danger li")).toHaveText([
      /^Screenshot 2026-12-01 100500\.png: the name is not one/,
      /^Screenshot 2026-13-01 at/,
    ]);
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
    await expect(
      page.getByText("not-a-screenshot.png: the name is not one"),
    ).toBeVisible();
  });

  test("crops, signs and uploads a screenshot", async ({ page }) => {
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await makeScreenshot(page);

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
    await page.setInputFiles("#fileInput", file(name, png));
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

  test("names damaged files and continues with the others", async ({
    page,
  }) => {
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await makeScreenshot(page);
    await page.setInputFiles("#fileInput", [
      file(NAMES[0], Buffer.from("not an image")),
      file(NAMES[1], Buffer.alloc(0)),
      // browsers show the part that they can read
      file(NAMES[2], png.subarray(0, png.length - 100)),
      file(NAMES[3], png),
    ]);
    await expect(page.getByText("3 of 4 files cannot be used")).toBeVisible();
    await expect(
      page.getByText("1 screenshot is ready to upload."),
    ).toBeVisible();
    const messages = page.locator(".alert-danger li");
    await expect(messages).toHaveText(
      NAMES.slice(0, 3).map(
        (name) => `Could not read ${name}. The file may be damaged.`,
      ),
    );
    await expect(page.locator("#screenshots img")).toHaveAttribute(
      "alt",
      NAMES[3],
    );
  });

  test("refuses a cut-off screenshot, and no whole one", async ({ page }) => {
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await makeScreenshot(page);
    const jpeg = await page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext("2d").drawImage(image, 0, 0);
      return canvas.toDataURL("image/jpeg", 1).split(",")[1];
    }, png.toString("base64"));
    await page.setInputFiles("#fileInput", [
      file(NAMES[0], png.subarray(0, png.length / 2)),
      // some programs add something at the end
      file(NAMES[1], Buffer.concat([png, Buffer.from("more")])),
      // browsers look at the content, not the name
      file(NAMES[2], Buffer.from(jpeg, "base64")),
    ]);
    await expect(
      page.getByText("2 screenshots are ready to upload."),
    ).toBeVisible();
    await expect(page.locator(".alert-danger li")).toHaveText([
      `Could not read ${NAMES[0]}. The file may be damaged.`,
    ]);
  });

  test("tells what is wrong with a picture", async ({ page }) => {
    await page.goto("/upload", { waitUntil: "networkidle" });
    const [small, empty] = await page.evaluate(() =>
      [
        [100, 50],
        [800, 600],
      ].map(([width, height]) => {
        const canvas = Object.assign(document.createElement("canvas"), {
          width,
          height,
        });
        canvas.getContext("2d").fillRect(0, 0, width, height);
        return canvas.toDataURL("image/png").split(",")[1];
      }),
    );
    await page.setInputFiles("#fileInput", [
      file(NAMES[0], Buffer.from(small, "base64")),
      file(NAMES[1], Buffer.from(empty, "base64")),
    ]);
    await expect(page.getByText("2 of 2 files cannot be used")).toBeVisible();
    const messages = page.locator(".alert-danger li");
    await expect(messages.nth(0)).toContainText("without cropping");
    await expect(messages.nth(1)).toContainText("no owl search was found");
    await expect(page.getByText("ready to upload")).toHaveCount(0);
  });

  test("shows the files that the server rejected", async ({ page }) => {
    const rejected = [
      { name: NAMES[1], reason: "another file has the same name" },
      { name: NAMES[2], reason: "something new" },
    ];
    await answerUploads(page, { json: { task_id: "new-task", rejected } });
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await makeScreenshot(page);
    const files = NAMES.slice(0, 3).map((name) => file(name, png));
    await page.setInputFiles("#fileInput", files);
    await page.locator("#upload-button").click();

    const alert = page.locator(".alert-danger");
    await expect(alert).toContainText(
      "1 screenshot was uploaded. These files were not:",
    );
    await expect(alert.locator("li")).toHaveText([
      `${NAMES[1]}: another file in this upload has the same name`,
      `${NAMES[2]}: something new`,
    ]);
    // the others were uploaded
    await expect(page.locator("#last-upload a")).toBeVisible();
    await alert.getByLabel("Close").click();
    await expect(alert).toHaveCount(0);
  });

  test("counts the files that were not uploaded", async ({ page }) => {
    const reason = "not a screenshot of a search";
    const rejected = [{ name: NAMES[0], reason }];
    await answerUploads(page, { json: { task_id: "new-task", rejected } });
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await makeScreenshot(page);
    // each preview has its own color, to see which one is kept
    const other = await page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 600;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      context.fillStyle = "red";
      context.fillRect(200, 170, 20, 10);
      return canvas.toDataURL("image/png").split(",")[1];
    }, png.toString("base64"));
    await page.setInputFiles("#fileInput", [
      file(NAMES[0], png),
      file(NAMES[1], Buffer.from(other, "base64")),
      file(NAMES[2], Buffer.from("not an image")),
    ]);
    await expect(page.getByText("1 of 3 files cannot be used")).toBeVisible();
    await page.locator("#upload-button").click();

    const alert = page.locator(".alert-danger");
    await expect(alert).toContainText("1 screenshot was uploaded.");
    await expect(alert.locator("li")).toHaveText([
      `Could not read ${NAMES[2]}. The file may be damaged.`,
      `${NAMES[0]}: it does not show the results of an owl search`,
    ]);
    const hasRed = await page
      .locator("#last-upload img")
      .evaluate(async (img) => {
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const context = canvas.getContext("2d");
        context.drawImage(img, 0, 0);
        const { data } = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height,
        );
        return data.some(
          (value, i) => i % 4 === 0 && value > 200 && data[i + 1] < 50,
        );
      });
    expect(hasRed, "the preview is a screenshot that was uploaded").toBe(true);
  });

  test("still names the unread files after a second try", async ({ page }) => {
    let response = { status: 503, json: {} };
    await page.route("**/api/v1/token", (route) =>
      route.fulfill({ json: { access_token: "secret" } }),
    );
    await page.route("**/api/v1/upload", (route) => route.fulfill(response));
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await makeScreenshot(page);
    await page.setInputFiles("#fileInput", [
      file(NAMES[0], png),
      file(NAMES[1], Buffer.from("not an image")),
    ]);
    await page.locator("#upload-button").click();
    const alert = page.locator(".alert-danger");
    await expect(alert).toContainText("could not process the upload");
    response = { json: { task_id: "new-task" } };
    await page.locator("#upload-button").click();
    await expect(alert).toContainText("1 screenshot was uploaded.");
    await expect(alert.locator("li")).toHaveText([
      `Could not read ${NAMES[1]}. The file may be damaged.`,
    ]);
  });

  test("shows no picture if it can be one that was refused", async ({
    page,
  }) => {
    const rejected = [
      { name: NAMES[0], reason: "not a screenshot of a search" },
      { name: NAMES[1], reason: "another file has the same name" },
    ];
    await answerUploads(page, { json: { task_id: "new-task", rejected } });
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await makeScreenshot(page);
    await page.setInputFiles("#fileInput", [
      file(NAMES[0], png),
      file(NAMES[1], png),
      file(NAMES[1], png),
    ]);
    await page.locator("#upload-button").click();
    await expect(page.locator("#last-upload a")).toHaveAttribute(
      "href",
      "/listing/new-task",
    );
    await expect(page.locator("#last-upload img")).toHaveCount(0);
  });

  test("takes no other files while it reads or uploads", async ({ page }) => {
    let answer;
    const waiting = new Promise((resolve) => (answer = resolve));
    await page.route("**/api/v1/token", (route) =>
      route.fulfill({ json: { access_token: "secret" } }),
    );
    await page.route("**/api/v1/upload", async (route) => {
      await waiting;
      await route.fulfill({ json: { task_id: "new-task" } });
    });
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await makeScreenshot(page);
    const drop = (names, content) =>
      page.evaluate(
        ([names, content]) => {
          const bytes = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
          const data = new DataTransfer();
          for (const name of names)
            data.items.add(new File([bytes], name, { type: "image/png" }));
          window.dispatchEvent(new DragEvent("drop", { dataTransfer: data }));
        },
        [names, content],
      );
    const browse = page.getByRole("button", { name: "Browse..." });

    // both at once, so that the second comes while the first is read
    await page.evaluate(() => {
      const read = FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL = function (blob) {
        setTimeout(() => read.call(this, blob), 300);
      };
    });
    await drop(NAMES.slice(0, 2), png.toString("base64"));
    await expect(browse).toBeDisabled();
    await drop([NAMES[2]], btoa("not an image"));
    await expect(page.getByText("2 screenshots are ready")).toBeVisible();
    await expect(page.locator(".alert-danger")).toHaveCount(0);
    await expect(browse).toBeEnabled();

    await page.locator("#upload-button").click();
    await expect(page.getByText("Uploading...")).toBeVisible();
    await expect(browse).toBeDisabled();
    await expect(page.locator("#upload-button")).toBeDisabled();
    await drop([NAMES[3]], png.toString("base64"));
    await page.keyboard.press("Delete");
    await expect(page.locator("#screenshots img")).toHaveCount(2);
    answer();
    await expect(page.locator("#last-upload a")).toBeVisible();
    await expect(browse).toBeEnabled();
  });

  test("counts the steps of an upload, without names", async ({ page }) => {
    const events = () =>
      page.evaluate(() =>
        window.dataLayer
          .map((call) => [...call])
          .filter(([, name]) => String(name).startsWith("upload_"))
          .map(([, name, { files, refused, reason, by }]) => ({
            [name.slice(7)]: { files, refused, reason, by },
          })),
      );
    await page.goto("/upload");
    const png = await makeScreenshot(page);
    await page.setInputFiles("#fileInput", [
      file(NAMES[0], png),
      file(NAMES[1], png),
      file("holiday.png", png),
      file(NAMES[2], png.subarray(0, -20)),
    ]);
    const chosen = [
      { files: { files: 2, refused: 2 } },
      { refused: { reason: "name", files: 1, by: "browser" } },
      { refused: { reason: "damaged", files: 1, by: "browser" } },
    ];
    await expect.poll(events).toEqual(chosen);

    const button = page.locator("#upload-button");
    await answerUploads(page, { status: 429, body: "<html>" });
    await button.click();
    const failed = [
      ...chosen,
      { start: { files: 2 } },
      { fail: { reason: "too_many", files: 2 } },
    ];
    await expect.poll(events).toEqual(failed);

    const reason = "not a screenshot of a search";
    const rejected = [{ name: NAMES[1], reason }];
    await answerUploads(page, { json: { task_id: "new-task", rejected } });
    await button.click();
    await expect
      .poll(events)
      .toEqual([
        ...failed,
        { start: { files: 2 } },
        { refused: { reason: "no_search", files: 1, by: "server" } },
        { finish: { files: 1 } },
      ]);
    const all = await page.evaluate(() =>
      JSON.stringify(window.dataLayer.map((call) => [...call])),
    );
    for (const secret of ["holiday", "MapleLegends_", "new-task", "secret"])
      expect(all).not.toContain(secret);
  });

  test("tells why an upload failed", async ({ page }) => {
    let response;
    await page.route("**/api/v1/token", (route) =>
      route.fulfill({ json: { access_token: "secret" } }),
    );
    await page.route("**/api/v1/upload", (route) =>
      response ? route.fulfill(response) : route.abort(),
    );
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await makeScreenshot(page);
    await page.setInputFiles("#fileInput", file(NAMES[0], png));

    const reason = "not a screenshot of a search";
    const cases = [
      [
        { status: 400, json: { rejected: [{ name: NAMES[0], reason }] } },
        "Nothing was uploaded",
      ],
      [{ status: 503, json: {} }, "could not process the upload"],
      [{ status: 429, body: "<html>" }, "too many uploads"],
      [{ status: 401, body: "" }, "status 401"],
      [null, "check your connection"],
    ];
    for (const [answer, text] of cases) {
      response = answer;
      await page.locator("#upload-button").click();
      await expect(page.locator(".alert-danger")).toContainText(text);
      // the screenshot stays, so that one can try again
      await expect(page.locator("#screenshots img")).toHaveCount(1);
      await expect(page.locator("#upload-button")).toBeEnabled();
    }
  });
});

// shows two batches of the desktop app, where the command in window.fails fails
async function openBatches(page) {
  await page.goto("/upload", { waitUntil: "networkidle" });
  const png = (await makeScreenshot(page)).toString("base64");
  await page.addInitScript(
    ([uri, names]) => {
      const answers = {
        list_batches: names.map((name, i) => ({
          name: `batch ${i}`,
          datetime: `2026-12-0${i + 1}T10:00:00`,
          items: [{ name, datetime: "2026-12-01T10:00:00" }],
        })),
        list_screenshots: [],
        get_screenshot_uri_batch: [uri],
      };
      window.__TAURI__ = {};
      window.__TAURI_IPC__ = ({ cmd, callback, error }) =>
        setTimeout(() =>
          window.fails === cmd
            ? window[`_${error}`]("no batches")
            : window[`_${callback}`](answers[cmd]),
        );
    },
    [`data:image/png;base64,${png}`, NAMES.slice(0, 2)],
  );
  await page.route("**/api/v1/token", (route) =>
    route.fulfill({ json: { access_token: "secret" } }),
  );
}

test("the desktop app keeps its batch until the upload is done", async ({
  page,
}) => {
  await openBatches(page);
  let answer;
  const waiting = new Promise((resolve) => (answer = resolve));
  await page.route("**/api/v1/upload", async (route) => {
    await waiting;
    await route.fulfill({ json: { task_id: "first-task" } });
  });
  await page.goto("/screenshots");
  const choices = page.getByRole("button", {
    name: "Upload to OwlRepo",
    exact: true,
  });
  await choices.first().click();
  await expect(page.locator(`img[alt="${NAMES[0]}"]`)).toBeVisible();
  await page.locator("#upload-button").click();
  await expect(choices.first()).toBeDisabled();
  await expect(choices.last()).toBeDisabled();
  answer();
  await expect(page.locator("#last-upload a")).toHaveAttribute(
    "href",
    "/listing/first-task",
  );
  // only the first one was uploaded, and the other can be chosen now
  await expect(choices).toHaveCount(1);
  await choices.click();
  await expect(page.locator(`img[alt="${NAMES[1]}"]`)).toBeVisible();
});

test("an upload of the desktop app worked, also if the list cannot be read again", async ({
  page,
}) => {
  await openBatches(page);
  await page.route("**/api/v1/upload", (route) =>
    route.fulfill({ json: { task_id: "first-task" } }),
  );
  await page.goto("/screenshots");
  const choices = page.getByRole("button", {
    name: "Upload to OwlRepo",
    exact: true,
  });
  await choices.first().click();
  await expect(page.locator(`img[alt="${NAMES[0]}"]`)).toBeVisible();
  await page.evaluate(() => (window.fails = "list_batches"));
  const failed = page.waitForEvent("console", (message) =>
    message.text().includes("no batches"),
  );
  await page.locator("#upload-button").click();
  await failed;
  await expect(page.locator("#last-upload a")).toHaveAttribute(
    "href",
    "/listing/first-task",
  );
  await expect(page.locator(".alert-danger")).toHaveCount(0);
  await expect(choices.first()).toBeEnabled();
});

for (const width of [360, 390]) {
  test(`a preview fits at ${width} pixels, and the upload stays the same`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await answerUploads(page, { json: { task_id: "phone-task" } });
    // Playwright leaves out the files of a request in WebKit
    await page.addInitScript(() => {
      const { fetch } = window;
      window.fetch = async (url, options) => {
        if (options?.body instanceof FormData) {
          const file = options.body.get("file[]");
          window.sent = Array.from(new Uint8Array(await file.arrayBuffer()));
        }
        return fetch(url, options);
      };
    });
    await page.goto("/upload", { waitUntil: "networkidle" });
    await page.setInputFiles(
      "#fileInput",
      file(NAMES[0], await makeScreenshot(page)),
    );
    const box = page.locator("#screenshots");
    const image = box.locator("img");
    const extra = () => box.evaluate((el) => el.scrollWidth - el.clientWidth);
    await expect(image).toHaveAttribute("alt", NAMES[0]);
    expect(await extra()).toBeLessThanOrEqual(0);
    const { shape, whole, src } = await image.evaluate((img) => ({
      shape: img.width / img.height,
      whole: img.naturalWidth / img.naturalHeight,
      src: img.src,
    }));
    expect(shape).toBeCloseTo(whole, 1);

    await image.click();
    await expect(image).toHaveClass(/selected/);
    await image.click();
    await expect(image).not.toHaveClass(/selected/);

    await page.locator("#upload-button").click();
    await expect(page.locator("#last-upload a")).toBeVisible();
    const sent = Buffer.from(await page.evaluate(() => window.sent));
    expect(sent.equals(Buffer.from(src.split(",")[1], "base64"))).toBe(true);
    // the last upload has a preview too
    await expect(page.locator("#last-upload img")).toBeVisible();
    expect(await extra()).toBeLessThanOrEqual(0);
  });
}

test("the page of the desktop app has a title", async ({ page }) => {
  await page.goto("/screenshots");
  await expect(page).toHaveTitle("Screenshots | OwlRepo");
});

test.describe("Upload on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("points to the computer, and still has the form", async ({ page }) => {
    await answerUploads(page, { json: { task_id: "phone-task" } });
    await page.goto("/upload", { waitUntil: "networkidle" });
    const browse = page.getByRole("button", { name: "Browse..." });
    await expect(page.getByText("upload them there")).toBeVisible();
    await expect(browse).toBeHidden();
    await expect(
      page.getByRole("heading", { name: "Top Uploaders" }),
    ).toBeVisible();
    // the hidden form takes no files
    const isUsed = () =>
      page.evaluate(() => {
        const event = new DragEvent("dragover", {
          bubbles: true,
          cancelable: true,
        });
        return !document.body.dispatchEvent(event);
      });
    expect(await isUsed()).toBe(false);

    await page.getByRole("button", { name: /anyway/ }).tap();
    expect(await isUsed()).toBe(true);
    await expect(page.getByText("upload them there")).toBeHidden();
    await expect(browse).toBeFocused();
    const screenshot = await makeScreenshot(page);
    const chooser = page.waitForEvent("filechooser");
    await browse.tap();
    await (await chooser).setFiles(file(NAMES[0], screenshot));
    await page.locator("#upload-button").tap();
    await expect(page.locator("#last-upload a")).toHaveAttribute(
      "href",
      "/listing/phone-task",
    );
  });

  test("the desktop app has the form", async ({ page }) => {
    await page.addInitScript(() => (window.__TAURI__ = {}));
    await page.goto("/upload", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "Browse..." })).toBeVisible();
    await page.locator("nav summary").tap();
    const links = page.locator("nav[aria-label='Main pages'] li a");
    await expect(links.nth(0)).toHaveText("Upload");
    await expect(links.nth(1)).toHaveText("Screenshots");
  });
});

test("a narrow window on a computer has the form", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/upload", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Browse..." })).toBeVisible();
  await expect(page.getByText("upload them there")).toBeHidden();
});

test("Delete in the search keeps the chosen screenshots", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/upload", { waitUntil: "networkidle" });
  await page.setInputFiles(
    "#fileInput",
    file(NAMES[0], await makeScreenshot(page)),
  );
  const image = page.locator(`img[alt="${NAMES[0]}"]`);
  await image.click();
  await expect(image).toHaveClass(/selected/);
  const field = page.getByRole("combobox", { name: "Go to an item" });
  await field.fill("glove");
  await field.press("Home");
  await field.press("Delete");
  await expect(field).toHaveValue("love");
  await expect(image).toBeVisible();
  await field.blur();
  await page.keyboard.press("Delete");
  await expect(image).toHaveCount(0);
});

test("Delete keeps the screenshots of a hidden form", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  await page.goto("/upload", { waitUntil: "networkidle" });
  await page.setInputFiles(
    "#fileInput",
    file(NAMES[0], await makeScreenshot(page)),
  );
  const image = page.locator(`img[alt="${NAMES[0]}"]`);
  await image.click();
  await expect(image).toHaveClass(/selected/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(image).toBeHidden();
  await page.keyboard.press("Delete");
  await page.getByRole("button", { name: /anyway/ }).tap();
  await expect(image).toBeVisible();
  await context.close();
});

test("other pages do not react to files", async ({ page }) => {
  const isUsed = () =>
    page.evaluate(() => {
      const event = new DragEvent("dragover", {
        bubbles: true,
        cancelable: true,
      });
      return !document.body.dispatchEvent(event);
    });
  await page.goto("/upload", { waitUntil: "networkidle" });
  expect(await isUsed()).toBe(true);
  await page.locator("nav.navbar").getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL("/about");
  expect(await isUsed()).toBe(false);
});

for (const { device, ...viewport } of [
  { device: "a computer", width: 1280, height: 800 },
  { device: "a phone", width: 390, height: 844 },
]) {
  test(`"learn how" leads to the instructions on ${device}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    // the last upload has a picture above the instructions
    await page.addInitScript(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 413;
      canvas.height = 50;
      localStorage.setItem("last-upload-data-url", canvas.toDataURL());
      localStorage.setItem("last-upload-task-id", "a");
    });
    const heading = page.getByRole("heading", { name: "Upload Instructions" });
    /** The heading is near the top, also after the picture moved it a bit. */
    const expectTop = async () => {
      await expect(page.locator("#last-upload img")).toHaveCount(1);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(500);
      const { y } = await heading.boundingBox();
      // browsers scroll by whole pixels
      expect(y).toBeGreaterThan(-1);
      expect(y).toBeLessThan(viewport.height / 4);
    };
    await page.goto("/items");
    const href = await page.locator("tbody a").first().getAttribute("href");
    await page.goto(href, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "learn how" }).click();
    await expect(page).toHaveURL("/upload#instructions");
    await expectTop();
    // and from another site
    await page.goto("/about");
    await page.goto("/upload#instructions");
    await expectTop();
  });
}
