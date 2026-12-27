import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { answerUploads, file, makeScreenshot, NAMES } from "../helpers/upload";
import { startServer } from "../helpers/upload-server.mjs";

const PATH = "/api/v2/failed";

/** Collect the reports, and all addresses and texts that the page sends. */
function listen(page) {
  const reports = [];
  const sent = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    // the upload itself has the names
    if (!url.pathname.endsWith("/api/v1/upload"))
      sent.push(request.url() + (request.postData() ?? ""));
    if (url.pathname === PATH) reports.push(request.postDataJSON());
  });
  return { reports, sent };
}

/** An empty picture of any size. */
const draw = async (page, width, height) =>
  Buffer.from(
    await page.evaluate(
      ([width, height]) => {
        const canvas = Object.assign(document.createElement("canvas"), {
          width,
          height,
        });
        canvas.getContext("2d").fillRect(0, 0, width, height);
        return canvas.toDataURL("image/png").split(",")[1];
      },
      [width, height],
    ),
    "base64",
  );

test("reports each reason why the browser refused files", async ({ page }) => {
  const { reports, sent } = listen(page);
  const statuses = [];
  page.on("response", (response) => {
    if (response.url().includes(PATH)) statuses.push(response.status());
  });
  await page.goto("/upload", { waitUntil: "networkidle" });
  const png = await makeScreenshot(page);
  const large = await draw(page, 1280, 720);
  await page.setInputFiles("#fileInput", [
    file(NAMES[0], png),
    file("holiday.png", png),
    file("secret plan.png", png),
    file("Screenshot 2026-13-01 at 10.00.00.png", png),
    file("Maple_0001.png", png),
    file(NAMES[1], large),
    file(NAMES[2], large),
    file(NAMES[3], png.subarray(0, -20)),
    file("MapleLegends_01-12-2026_10-00-05.png", await draw(page, 800, 600)),
  ]);
  await expect(page.getByText("8 of 9 files cannot be used")).toBeVisible();
  await expect.poll(() => statuses).toEqual(Array(6).fill(204));
  const report = (reason, files, detail) => ({
    stage: "browser",
    reason,
    ...detail,
    files,
    desktop: false,
  });
  expect(reports).toEqual([
    report("name", 2, { name_kind: "other" }),
    report("name", 1, { name_kind: "mac" }),
    report("name", 1, { name_kind: "game" }),
    report("size", 2, { width: 1280, height: 720 }),
    report("damaged", 1),
    report("no_search", 1),
  ]);
  for (const secret of ["holiday", "secret", "2026-13", "Maple_", "Legends_"])
    expect(sent.join()).not.toContain(secret);
});

test("reports each failed upload once", async ({ page }) => {
  const { reports, sent } = listen(page);
  await page.goto("/upload", { waitUntil: "networkidle" });
  const png = await makeScreenshot(page);
  await page.setInputFiles(
    "#fileInput",
    NAMES.slice(0, 2).map((name) => file(name, png)),
  );
  const rejected = [
    { name: NAMES[0], reason: "not a png file" },
    { name: NAMES[1], reason: "another file has the same name" },
  ];
  const cases = [
    [{ status: 429, body: "<html>" }, [["upload", "too_many", 2]]],
    [{ status: 503, json: {} }, [["upload", "server", 2]]],
    [{ status: 401, body: "" }, [["upload", "other", 2]]],
    [null, [["upload", "network", 2]]],
    [
      { status: 400, json: { rejected } },
      [
        ["server", "not_png", 1],
        ["server", "same_name", 1],
      ],
    ],
  ];
  const short = () =>
    reports.map(({ stage, reason, files }) => [stage, reason, files]);
  const button = page.locator("#upload-button");
  for (const [answer, expected] of cases) {
    reports.length = 0;
    await answerUploads(page, answer);
    await button.click();
    await expect(page.locator(".alert-danger").first()).toBeVisible();
    await expect(button).toBeEnabled();
    await expect.poll(short).toEqual(expected);
  }
  await page.route("**/api/v1/token", (route) => route.abort());
  reports.length = 0;
  await button.click();
  await expect.poll(short).toEqual([["upload", "token", 2]]);
  expect(sent.join()).not.toContain("MapleLegends_");
});

for (const [state, answer] of [
  ["fails", (route) => route.fulfill({ status: 500 })],
  ["cannot be reached", (route) => route.abort()],
  ["never answers", () => {}],
]) {
  test(`uploads the same when the report ${state}`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const { reports } = listen(page);
    await page.route(`**${PATH}`, answer);
    const reason = "not a screenshot of a search";
    await answerUploads(page, {
      json: { task_id: "new-task", rejected: [{ name: NAMES[1], reason }] },
    });
    await page.goto("/upload", { waitUntil: "networkidle" });
    const png = await makeScreenshot(page);
    await page.setInputFiles("#fileInput", [
      file(NAMES[0], png),
      file(NAMES[1], png),
      file("holiday.png", png),
    ]);
    await page.locator("#upload-button").click();
    await expect(page.locator("#last-upload a")).toBeVisible();
    await expect(page.getByText("1 screenshot was uploaded")).toBeVisible();
    expect(reports).toHaveLength(2);
    expect(errors).toEqual([]);
  });
}

test("counts the uploads of the desktop app", async ({ page }) => {
  const { reports } = listen(page);
  await page.addInitScript(() => (window.__TAURI__ = {}));
  await page.goto("/upload", { waitUntil: "networkidle" });
  await page.setInputFiles("#fileInput", file("a.png", Buffer.from("x")));
  await expect
    .poll(() => reports.map(({ desktop }) => desktop))
    .toEqual([true]);
});

const AGENTS = [
  ["Windows NT 10.0) Chrome/159.0 Safari/537.36", "Windows", "Chrome"],
  ["Windows NT 10.0) Chrome/159.0 Safari/537.36 Edg/159.0", "Windows", "Edge"],
  ["X11; Linux x86_64) Chrome/159.0 Safari/537.36 OPR/99", "Linux", "Opera"],
  ["Linux; Android 16) Chrome/159.0 Mobile Safari", "Android", "Chrome"],
  ["Macintosh; Intel Mac OS X 10_15) Version/27 Safari", "macOS", "Safari"],
  ["iPhone; CPU iPhone OS 18_7 like Mac OS X) Safari", "iOS", "Safari"],
  ["Windows NT 10.0; rv:150.0) Firefox/150.0", "Windows", "Firefox"],
  ["secret-agent", "other", "other"],
];

test("logs only the values of the lists", async () => {
  const { server, url } = await startServer();
  let output = "";
  server.stdout.on("data", (chunk) => (output += chunk));
  server.stderr.on("data", (chunk) => (output += chunk));
  const post = async (data, agent = "secret-agent") => {
    const body = typeof data === "string" ? data : JSON.stringify(data);
    const headers = {
      "content-type": "application/json",
      "user-agent": agent,
    };
    const answer = await fetch(url + PATH, { method: "POST", headers, body });
    return answer.status;
  };
  const size = { stage: "browser", reason: "size", width: 1280, height: 720 };
  const end = { files: 3, desktop: false };
  const good = { ...size, ...end };
  const upload = { stage: "upload", reason: "other", ...end };
  try {
    for (const wrong of [
      "",
      "null",
      "[]",
      "{",
      { ...good, player: "someone" },
      { ...good, width: "1280" },
      { ...good, width: 123456 },
      { ...good, height: 7.5 },
      { ...good, height: undefined },
      { ...upload, width: 1280, height: 720 },
      { stage: "browser", reason: "name", ...end },
      { stage: "browser", reason: "name", name_kind: "holiday.png", ...end },
      { ...upload, reason: "damaged" },
      { ...upload, reason: "refused" },
      { ...upload, stage: "constructor" },
      { ...upload, stage: ["upload"] },
      { ...upload, files: 0 },
      { ...upload, files: -1 },
      { ...upload, desktop: "holiday" },
      `${JSON.stringify(good)}\n`,
      `${JSON.stringify(good)}\n${JSON.stringify(good)}`,
      JSON.stringify(good).padEnd(100_000),
    ])
      expect(await post(wrong), JSON.stringify(wrong).slice(0, 99)).toBe(400);
    expect((await fetch(url + PATH)).status).toBe(405);

    const mac = { stage: "browser", reason: "name", name_kind: "mac", ...end };
    expect(await post(mac)).toBe(204);
    for (const [agent] of AGENTS)
      expect(await post(good, `Mozilla/5.0 (${agent}`)).toBe(204);
    const { version } = JSON.parse(fs.readFileSync("package.json", "utf8"));
    const line = (report, os, browser) => ({
      event: "upload_failed",
      ...report,
      os,
      browser,
      site_version: version,
    });
    const logged = () =>
      output
        .split("\n")
        .filter((text) => text.startsWith("{"))
        .map((text) => JSON.parse(text));
    // the wrong ones came first, so they would be in here
    await expect
      .poll(logged)
      .toEqual([
        line(mac, "other", "other"),
        ...AGENTS.map(([, os, browser]) => line(good, os, browser)),
      ]);
    for (const secret of ["someone", "holiday", "secret", "Mozilla"])
      expect(output).not.toContain(secret);
  } finally {
    server.kill();
  }
});
