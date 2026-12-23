import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { test, expect } from "@playwright/test";

// Old uploads were read again by a better reader. Their pages use the new results
// only while the prices do, which the export says in uploads.json.
test.describe("Uploads that were read again", () => {
  test.skip(!!process.env.PW_DEV, "needs the build");

  let server;
  let url;
  let setState;
  test.beforeEach(async () => {
    const file = test.info().outputPath("state.json");
    setState = (state) => writeFileSync(file, JSON.stringify(state));
    setState({});
    server = spawn(
      process.execPath,
      ["--import", "./tests/helpers/upload-files.mjs", "build"],
      { env: { ...process.env, PORT: "0", STATE: file } },
    );
    url = await new Promise((resolve, reject) => {
      let output = "";
      const read = (chunk) => {
        output += chunk;
        const port = output.match(/Listening on \S+:(\d+)/)?.[1];
        if (port) resolve(`http://localhost:${port}`);
      };
      server.stdout.on("data", read);
      server.stderr.on("data", read);
      server.once("exit", () => reject(new Error(output)));
    });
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

  test("a name that is not a folder is ignored", async ({ request }) => {
    setState({ folder: "../uploads" });
    expect(await load(request, "both")).toBe("Old result");
  });
});
