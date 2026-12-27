import { test, expect } from "@playwright/test";

const ITEM = "Dark scroll for Claw for ATT 30%";
const ITEM_PAGE = "/items/dark_scroll_for_claw_for_att_30";

const dialog = (page) => page.getByRole("dialog", { name: "Feedback" });
const text = (page) => page.getByLabel("Your message");
const kind = (page) => page.getByLabel("What is it about?");
// the last one, below "Remove item"
const send = (page) => dialog(page).getByRole("button").last();
const link = (page, name) => page.getByRole("link", { name, exact: true });
const visit = (page, path) => page.goto(path, { waitUntil: "networkidle" });

/** Keep the texts that the page signs in window.signed. */
const watchSigning = (page) =>
  page.addInitScript(() => {
    window.signed = [];
    const { sign } = SubtleCrypto.prototype;
    SubtleCrypto.prototype.sign = function (algorithm, key, data) {
      const payload = new TextDecoder().decode(data).split(".")[1];
      const base64 = payload.replaceAll("-", "+").replaceAll("_", "/");
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      window.signed.push(JSON.parse(new TextDecoder().decode(bytes)));
      return sign.call(this, algorithm, key, data);
    };
  });
// each test is another visitor, because the server only takes some messages
test.beforeEach(({ page }) =>
  page.route("**/api/v2/feedback", (route, request) =>
    route.continue({
      headers: {
        ...request.headers(),
        "x-appengine-user-ip": crypto.randomUUID(),
      },
    }),
  ),
);

const events = (page) =>
  page.evaluate(() =>
    JSON.stringify(window.dataLayer.map((event) => [...event])),
  );

for (const { name, path, kind: chosen = "", message = "", item } of [
  { name: "Feedback", path: "/items" },
  { name: "Feedback", path: ITEM_PAGE, item: ITEM },
  { name: "Send feedback", path: "/about" },
  { name: "Wrong price?", path: ITEM_PAGE, kind: "price", item: ITEM },
  {
    name: "Missing an item?",
    kind: "missing",
    path: "/items?q=zz%26<qq",
    message: 'I could not find "zz&<qq".',
  },
  { name: "Still stuck?", path: "/upload", kind: "broken" },
]) {
  test(`"${name}" on ${path} opens the form, and closing it leaves no trace`, async ({
    page,
  }) => {
    await visit(page, path);
    if (path === "/upload")
      await page.setInputFiles("#fileInput", {
        name: "notes.png",
        mimeType: "image/png",
        buffer: Buffer.from("no picture"),
      });
    await expect(dialog(page)).toHaveCount(0);
    const before = [page.url(), await page.evaluate(() => history.length)];
    await link(page, name).focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeVisible();
    await expect(kind(page)).toHaveValue(chosen);
    await expect(text(page)).toHaveValue(message);
    await expect(dialog(page).getByText("Item:")).toHaveText(
      item ? [`Item: ${item}`] : [],
    );
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(link(page, name)).toBeFocused();
    expect([page.url(), await page.evaluate(() => history.length)]).toEqual(
      before,
    );
  });
}

test("sends signed messages with the keyboard, one after the other", async ({
  page,
}) => {
  await watchSigning(page);
  await page.setViewportSize({ width: 1200, height: 800 });
  await visit(page, `${ITEM_PAGE}?a=1#top`);
  for (const message of ["The search is great", "Another one"]) {
    await link(page, "Wrong price?").click();
    await expect(send(page)).toBeDisabled();
    await expect(page.locator("[name=website]")).toBeHidden();
    await dialog(page).getByRole("button", { name: "Remove item" }).focus();
    await page.keyboard.press("Tab");
    await expect(text(page)).toBeFocused();
    await page.keyboard.type(message);
    await page.keyboard.press("Tab");
    await expect(link(page, "your key")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(send(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog(page).getByRole("status")).toHaveText(
      "Thanks, your message was sent.",
    );
    await expect(text(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
  }
  // all that is sent, without the end of the address
  const signed = {
    kind: "price",
    item: ITEM,
    page: `${ITEM_PAGE}?a=1`,
    width: 1200,
    height: 800,
    site_version: expect.stringMatching(/^\d+\.\d+\.\d+$/),
    time: expect.stringMatching(/^\d{4}-.*Z$/),
  };
  expect(await page.evaluate(() => window.signed)).toEqual([
    { ...signed, message: "The search is great" },
    { ...signed, message: "Another one" },
  ]);
  expect(await events(page)).toContain("feedback_sent");
  expect(await events(page)).not.toContain("great");
});

test("keeps what people wrote, but not a suggestion", async ({ page }) => {
  await visit(page, "/items?q=zzzqqq");
  await link(page, "Missing an item?").click();
  await expect(dialog(page)).toBeVisible();
  // outside
  await page.mouse.click(5, 400);
  await expect(dialog(page)).toHaveCount(0);
  await link(page, "Feedback").click();
  await expect(text(page)).toHaveValue("");
  await expect(kind(page)).toHaveValue("");
  await text(page).fill("My own text");
  await dialog(page).getByRole("button", { name: "Close" }).click();
  await link(page, "Missing an item?").click();
  await expect(text(page)).toHaveValue("My own text");
  await expect(kind(page)).toHaveValue("missing");
  // it does not stay open on another page
  await dialog(page).getByRole("link", { name: "your key" }).click();
  await expect(page).toHaveURL("/personal#sign");
  await expect(dialog(page)).toHaveCount(0);
});

for (const path of ["/about", "/items?q=scroll"]) {
  test(`a link to ${path} fills in the form, and sends nothing by itself`, async ({
    page,
  }) => {
    await watchSigning(page);
    const requests = [];
    page.on("request", (request) => requests.push(request.url()));
    const message = 'Is <b>1 & 2</b> + "3%" ok?\n<img src=x onerror=alert(1)>';
    const fields = new URLSearchParams({
      kind: "idea",
      message,
      item: "<i>A&B",
    });
    await visit(page, `${path}#feedback&${fields}`);
    await expect(text(page)).toHaveValue(message);
    await expect(kind(page)).toHaveValue("idea");
    await expect(dialog(page)).toContainText("Item: <i>A&B");
    await expect(page).toHaveURL(path);
    expect(await page.evaluate(() => window.signed)).toEqual([]);

    await send(page).click();
    await expect(dialog(page)).toContainText("Thanks, your message was sent.");
    expect(await page.evaluate(() => window.signed)).toMatchObject([
      { kind: "idea", message, item: "<i>A&B", page: path },
    ]);
    // in the body of the message only
    expect(requests.join()).not.toContain("onerror");
    expect(await events(page)).not.toContain("onerror");

    // only once, and not more than people can write
    await page.reload({ waitUntil: "networkidle" });
    await expect(dialog(page)).toHaveCount(0);
    await page.evaluate(
      (message) => (location.hash = `feedback&kind=x&message=${message}`),
      "a".repeat(1500),
    );
    await expect(text(page)).toHaveValue("a".repeat(1000));
    await expect(kind(page)).toHaveValue("");
    await expect(dialog(page)).toContainText("0 characters left");
    await text(page).fill("a".repeat(899));
    await expect(dialog(page)).not.toContainText("characters left");
  });
}

test("is also a place for kind words", async ({ page }) => {
  await visit(page, "/");
  await link(page, "Feedback").click();
  await expect(dialog(page)).toContainText("kind words are all welcome");
  await expect(kind(page)).toHaveValue("");
  await kind(page).selectOption("Something I like");
  await text(page).fill("Thank you for the site!");
  await send(page).click();
  await expect(dialog(page)).toContainText("Thanks, your message was sent.");
});

test("keeps the message when it could not be sent", async ({ page }) => {
  await visit(page, "/about#feedback&kind=other");
  await text(page).fill("Hello");
  for (const [status, answer] of [
    [500, "was not sent"],
    [429, "too many messages"],
    [422, "clock of your device"],
    [0, "was not sent"],
  ]) {
    await page.route("**/api/v2/feedback", (route) =>
      status ? route.fulfill({ status }) : route.abort(),
    );
    await send(page).click();
    await expect(dialog(page).getByRole("alert")).toContainText(answer);
    await expect(text(page)).toHaveValue("Hello");
    await expect(send(page)).toHaveText("Try again");
    await expect(send(page)).toBeEnabled();
    await page.unroute("**/api/v2/feedback");
  }
});

test("says that a browser cannot keep a key", async ({ page }) => {
  await page.addInitScript(() => {
    SubtleCrypto.prototype.generateKey = () => Promise.reject(new Error("no"));
  });
  await visit(page, "/about#feedback&kind=other&message=Hello");
  await send(page).click();
  await expect(dialog(page).getByRole("alert")).toContainText("store a key");
  await expect(text(page)).toHaveValue("Hello");
});

test("More on a phone opens the form and closes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 667 });
  const tabs = page.getByRole("navigation", { name: "Main pages" });
  const more = tabs.locator("summary");
  const entry = tabs.getByRole("link", { name: "Feedback" });
  for (const [path, item] of [
    ["/", []],
    [ITEM_PAGE, [`Item: ${ITEM}`]],
  ]) {
    await visit(page, path);
    for (const close of [
      () => page.keyboard.press("Escape"),
      () => dialog(page).getByRole("button", { name: "Close" }).click(),
    ]) {
      await more.click();
      await expect(entry).toBeInViewport({ ratio: 1 });
      await entry.click();
      await expect(dialog(page)).toBeVisible();
      await expect(kind(page)).toHaveValue("");
      await expect(dialog(page).getByText("Item:")).toHaveText(item);
      await expect(tabs.locator("details")).not.toHaveAttribute("open");
      await close();
      await expect(dialog(page)).toHaveCount(0);
      await expect(more).toBeFocused();
      await expect(entry).toBeHidden();
    }
  }
});

test("a phone shows the form at the top, above its keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, `${ITEM_PAGE}#feedback&item=${encodeURIComponent(ITEM)}`);
  expect(await dialog(page).boundingBox()).toMatchObject({
    x: 0,
    y: 0,
    width: 390,
  });
  const field = await text(page).boundingBox();
  // about 400, and a wide font needs one more line above it
  expect(field.y + field.height).toBeLessThan(420);

  // some phones make the page smaller instead, and then the form scrolls
  await page.setViewportSize({ width: 390, height: 400 });
  await text(page).focus();
  await expect(text(page)).toBeInViewport({ ratio: 0.8 });
  expect((await dialog(page).boundingBox()).height).toBe(400);
  await send(page).scrollIntoViewIfNeeded();
  await expect(send(page)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("without dialogs, the forum opens instead", async ({ page }) => {
  await page.addInitScript(() => {
    delete HTMLDialogElement.prototype.showModal;
  });
  await page.route("https://forum.legends.ml/**", (route) =>
    route.fulfill({ body: "forum" }),
  );
  await visit(page, "/about");
  await link(page, "Send feedback").click();
  await expect(page).toHaveURL(/^https:\/\/forum\.legends\.ml/);
});

test("a search without results on Home goes on in Items", async ({ page }) => {
  await visit(page, "/");
  await page.locator("#search-box").fill("zz&<qq");
  await link(page, "Search all items").click();
  await expect(page).toHaveURL("/items?q=zz%26%3Cqq");
  await expect(link(page, "Missing an item?")).toBeVisible();
});
