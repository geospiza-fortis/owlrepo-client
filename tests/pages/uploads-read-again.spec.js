import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { startServer } from "../helpers/upload-server.mjs";

// Old uploads were read again by a better reader. Their pages use the new results
// only while the prices do, which the export says in uploads.json.
test.describe("Uploads that were read again", () => {
  test.skip(!!process.env.PW_DEV, "needs the build");

  let server;
  let url;
  let setState;
  let countRequests;
  test.beforeEach(async () => {
    const file = test.info().outputPath("state.json");
    setState = (state) => writeFileSync(file, JSON.stringify(state));
    countRequests = () =>
      existsSync(`${file}.log`)
        ? readFileSync(`${file}.log`, "utf8").split("\n").length - 1
        : 0;
    setState({});
    ({ server, url } = await startServer(file));
  });
  test.afterEach(() => server?.kill());

  const load = async (request, task, file = "slim.json") => {
    const response = await request.get(`${url}/api/v2/data/${task}/${file}`);
    if (!response.ok()) return response.status();
    return (await response.json()).payload[0].search.item;
  };

  test("are not used before the first export names them", async ({
    request,
  }) => {
    setState({ exportStatus: 404 });
    expect(await load(request, "both")).toBe("Old result");
  });

  test("are not used if the prices do not use them", async ({ request }) => {
    setState({ folder: null });
    expect(await load(request, "both")).toBe("Old result");
  });

  test("are used together with the prices", async ({ page, request }) => {
    setState({ folder: "glyphs2" });
    expect(await load(request, "both")).toBe("New result");
    // the raw text was not stored again
    expect(await load(request, "both", "full.json")).toBe("Old raw text");
    await page.goto(`${url}/listing/both`);
    await expect(
      page.locator(".tabulator-row", { hasText: "New result" }).first(),
    ).toBeVisible();
  });

  test("fall back to the old result if there is no new one", async ({
    request,
  }) => {
    setState({ folder: "glyphs2" });
    expect(await load(request, "only-old")).toBe("Old result");
    expect(await load(request, "neither")).toBe(404);
  });

  test("do not show an old price as new if storage fails", async ({
    request,
  }) => {
    setState({ folder: "glyphs2", broken: true });
    expect(await load(request, "both")).toBe(503);
  });

  test("are not used any more after going back", async ({ request }) => {
    setState({ folder: "glyphs2" });
    expect(await load(request, "both")).toBe("New result");
    setState({ folder: null, hours: 3 });
    expect(await load(request, "both")).toBe("Old result");
  });

  const FAILURES = [
    "server error",
    "dropped connection",
    "invalid file",
    "no answer",
  ];
  // the item, and whether the response can be saved
  const loadBoth = async (request) => {
    const response = await request.get(`${url}/api/v2/data/both/slim.json`);
    expect(response.status()).toBe(200);
    const headers = response.headers();
    const temporary = headers["x-temporary"] === "1";
    expect(headers["cache-control"] === "no-store").toBe(temporary);
    const item = (await response.json()).payload[0].search.item;
    return temporary ? `${item}, temporary` : item;
  };

  for (const failure of FAILURES) {
    test(`${failure} without an earlier answer`, async ({ request }) => {
      setState({ folder: "glyphs2", failure });
      const start = Date.now();
      expect(await loadBoth(request)).toBe("Old result, temporary");
      expect(Date.now() - start).toBeLessThan(4000);
      // it only asks again if there is time left
      expect(countRequests()).toBe(failure === "no answer" ? 1 : 2);
      // the failure is not remembered
      setState({ folder: "glyphs2" });
      expect(await loadBoth(request)).toBe("New result");
    });

    for (const { name, answer, expected } of [
      {
        name: "a missing file",
        answer: { exportStatus: 404 },
        expected: "Old result",
      },
      { name: "no folder", answer: { folder: null }, expected: "Old result" },
      {
        name: "a folder",
        answer: { folder: "glyphs2" },
        expected: "New result",
      },
    ]) {
      test(`${failure} after ${name}`, async ({ request }) => {
        setState(answer);
        expect(await loadBoth(request)).toBe(expected);
        // the answer expired, a short and a long time ago
        for (const hours of [1.5, 48]) {
          setState({ failure, hours });
          const start = Date.now();
          expect(await loadBoth(request)).toBe(expected);
          expect(Date.now() - start).toBeLessThan(4000);
        }
        // the failure did not replace the answer, and a new one does
        const folder = expected === "New result" ? null : "glyphs2";
        setState({ folder, hours: 96 });
        await expect
          .poll(() => loadBoth(request))
          .toBe(folder ? "New result" : "Old result");
      });
    }
  }

  test("a single failure is not noticed", async ({ request }) => {
    setState({
      folder: "glyphs2",
      failure: "dropped connection",
      failures: 1,
    });
    expect(await loadBoth(request)).toBe("New result");
  });

  for (const answer of [
    { exportStatus: 404 },
    { folder: null },
    { folder: "glyphs2" },
  ]) {
    test(`${JSON.stringify(answer)} is remembered`, async ({ request }) => {
      setState(answer);
      const first = await loadBoth(request);
      expect(await loadBoth(request)).toBe(first);
      expect(countRequests()).toBe(1);
    });
  }

  test("a name that is not a folder is ignored", async ({ request }) => {
    setState({ folder: "../uploads" });
    expect(await load(request, "both")).toBe("Old result");
  });
});
