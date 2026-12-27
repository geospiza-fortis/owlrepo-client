import { test, expect } from "@playwright/test";

const form = (page) => page.locator("#feedback");
const text = (page) => page.getByLabel("Your message");
const kind = (page) => page.getByLabel("What is it about?");
// the last one, below "Remove item"
const send = (page) => form(page).getByRole("button").last();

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

test("the footer opens the form, with the item people come from", async ({
  page,
}) => {
  const name = "Dark scroll for Claw for ATT 30%";
  await page.goto("/items/dark_scroll_for_claw_for_att_30", {
    waitUntil: "networkidle",
  });
  await page.locator("footer").getByRole("link", { name: "Feedback" }).click();
  await expect(page).toHaveURL("/about#feedback");
  await expect(form(page)).toContainText(`Item: ${name}`);
  // also after a slow scroll would be over
  await page.waitForTimeout(1500);
  await expect(form(page).getByRole("heading")).toBeInViewport();
  // the keyboard continues in the form
  await expect(form(page)).toBeFocused();
  await page.getByRole("button", { name: "Remove item" }).click();
  await expect(form(page)).not.toContainText(name);
});

test("sends a signed message with the keyboard, without the field for bots", async ({
  page,
}) => {
  await watchSigning(page);
  await page.goto("/about", { waitUntil: "networkidle" });
  await expect(form(page)).not.toContainText("Item:");
  await expect(send(page)).toBeDisabled();
  await expect(page.locator("[name=website]")).toBeHidden();
  await kind(page).focus();
  await page.keyboard.press("Tab");
  await expect(text(page)).toBeFocused();
  await page.keyboard.type("The search is great");
  await page.keyboard.press("Tab");
  await expect(send(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(send(page)).toHaveText("Sending...");
  await expect(form(page).getByRole("status")).toHaveText(
    "Thanks, we read this.",
  );
  await expect(text(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.signed)).toEqual([
    {
      kind: "price",
      message: "The search is great",
      time: expect.stringMatching(/^\d{4}-.*Z$/),
    },
  ]);
});

test("a link fills in the form, and sends nothing by itself", async ({
  page,
}) => {
  await watchSigning(page);
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  const message = 'Is <b>1 & 2</b> + "3%" right?\n<img src=x onerror=alert(1)>';
  const link = new URLSearchParams({ kind: "idea", message, item: "<i>A&B" });
  await page.goto(`/about#feedback&${link}`, { waitUntil: "networkidle" });
  await expect(text(page)).toHaveValue(message);
  await expect(kind(page)).toHaveValue("idea");
  await expect(form(page)).toContainText("Item: <i>A&B");
  await expect(form(page).getByRole("heading")).toBeInViewport();
  await expect(page).toHaveURL("/about#feedback");
  expect(await page.evaluate(() => window.signed)).toEqual([]);
  expect(requests.join()).not.toContain("onerror");

  await send(page).click();
  await expect(form(page)).toContainText("Thanks, we read this.");
  // analytics never get the message
  const events = await page.evaluate(() =>
    JSON.stringify(window.dataLayer.map((event) => [...event])),
  );
  expect(events).toContain("send_feedback");
  expect(events).not.toContain("onerror");
  expect(await page.evaluate(() => window.signed)).toMatchObject([
    { kind: "idea", message, item: "<i>A&B" },
  ]);

  // only once, and not more than people can write
  await page.reload({ waitUntil: "networkidle" });
  await expect(text(page)).toHaveValue("");
  await page.goto("/");
  await page.goto(`/about#feedback&kind=x&message=${"a".repeat(1500)}`);
  await expect(text(page)).toHaveValue("a".repeat(1000));
  await expect(kind(page)).toHaveValue("price");
});

test("keeps the message when it could not be sent", async ({ page }) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  for (const [message, answer] of [
    ["fail", "was not sent"],
    ["many", "too many messages"],
  ]) {
    await text(page).fill(message);
    await send(page).click();
    await expect(form(page).getByRole("alert")).toContainText(answer);
    await expect(text(page)).toHaveValue(message);
    await expect(send(page)).toHaveText("Try again");
    await expect(send(page)).toBeEnabled();
  }
});

test("says that a browser cannot keep a key", async ({ page }) => {
  await page.addInitScript(() => {
    SubtleCrypto.prototype.generateKey = () => Promise.reject(new Error("no"));
  });
  await page.goto("/about", { waitUntil: "networkidle" });
  await text(page).fill("Hello");
  await send(page).click();
  await expect(form(page).getByRole("alert")).toContainText("store a key");
  await expect(text(page)).toHaveValue("Hello");
});

test("counts only near the limit", async ({ page }) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  await text(page).fill("a".repeat(899));
  await expect(form(page)).not.toContainText("characters left");
  await text(page).fill("a".repeat(960));
  await expect(form(page)).toContainText("40 characters left");
});
