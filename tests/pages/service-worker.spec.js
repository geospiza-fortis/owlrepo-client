import { writeFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { startServer } from "../helpers/upload-server.mjs";

// This test runs in the "service-worker" project (see playwright.config.js),
// and in Firefox and WebKit (see playwright.phone.config.js).
// Verifies the SW registers, activates, and caches static assets under
// SvelteKit's build output.
//
// The full 302 → GCS → cache flow requires CORS from the production domain
// and is verified via staging deploy smoke test.

const isDevServer = !!process.env.PW_DEV;

// the other tests block it
test.use({ serviceWorkers: "allow" });

test.describe("Service worker lifecycle", () => {
  test("registers, activates, and caches static assets", async ({ page }) => {
    await page.goto("/");

    const swInfo = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) => {
          navigator.serviceWorker.addEventListener("controllerchange", resolve);
        });
      }

      const cacheNames = await caches.keys();
      const assetCache = cacheNames.find((name) => name.startsWith("cache"));
      let cachedUrls = [];
      if (assetCache) {
        const cache = await caches.open(assetCache);
        const keys = await cache.keys();
        cachedUrls = keys.map((r) => r.url);
      }

      return {
        active: !!reg.active,
        controller: !!navigator.serviceWorker.controller,
        scope: reg.scope,
        cacheNames,
        cachedAssetCount: cachedUrls.length,
        hasAppAssets: cachedUrls.some((u) => u.includes("/_app/")),
        hasStaticAssets: cachedUrls.some((u) => u.includes("/favicon.png")),
      };
    });

    expect(swInfo.active).toBe(true);
    expect(swInfo.controller).toBe(true);
    expect(swInfo.scope).toBe(new URL("/", page.url()).href);
    expect(swInfo.cacheNames.length).toBeGreaterThan(0);
    expect(swInfo.cachedAssetCount).toBeGreaterThan(0);
    // In dev mode, the list of built files is empty so only static files
    // are cached — no /_app/ assets exist until a production build.
    if (!isDevServer) {
      expect(swInfo.hasAppAssets).toBe(true);
    }
    expect(swInfo.hasStaticAssets).toBe(true);
  });

  // DuckDB loads its extensions like this
  test("answers a worker that blocks until it has the response", async ({
    page,
  }) => {
    await page.goto("/about");
    const status = await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller)
        await new Promise((resolve) =>
          navigator.serviceWorker.addEventListener("controllerchange", resolve),
        );
      const script = `
        const request = new XMLHttpRequest();
        request.open("GET", "${location.origin}/robots.txt", false);
        request.send();
        postMessage(request.status);
      `;
      const worker = new Worker(URL.createObjectURL(new Blob([script])));
      return new Promise((resolve) => {
        worker.onmessage = ({ data }) => resolve(data);
        setTimeout(() => resolve("no response"), 10_000);
      });
    });
    expect(status).toBe(200);
  });

  test("does not save the temporary results of an upload", async ({ page }) => {
    test.skip(isDevServer, "needs the build");
    const file = test.info().outputPath("state.json");
    const setState = (state) => writeFileSync(file, JSON.stringify(state));
    setState({ folder: "glyphs2", failure: "server error" });
    const { server, url } = await startServer(file);
    try {
      await page.goto(`${url}/about`);
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        if (navigator.serviceWorker.controller) return;
        await new Promise((resolve) =>
          navigator.serviceWorker.addEventListener("controllerchange", resolve),
        );
      });
      const open = async (item) => {
        await page.goto(`${url}/listing/both`);
        await expect(
          page.locator(".tabulator-row", { hasText: item }).first(),
        ).toBeVisible();
      };
      const getSaved = () =>
        page.evaluate(async () => {
          const response = await caches.match("/api/v2/data/both/slim.json");
          return response && (await response.json()).payload[0].search.item;
        });

      await open("Old result");
      // the page itself is saved after its data was requested
      await expect
        .poll(() =>
          page.evaluate(async () => !!(await caches.match("/listing/both"))),
        )
        .toBe(true);
      expect(await getSaved()).toBeUndefined();

      setState({ folder: "glyphs2" });
      await open("New result");
      await expect.poll(getSaved).toBe("New result");
    } finally {
      server.kill();
    }
  });

  test("finds items on a phone without a connection", async ({ page }) => {
    test.skip(isDevServer, "needs the build");
    await page.setViewportSize({ width: 390, height: 844 });
    const { server, url } = await startServer();
    const search = async () => {
      await page
        .getByRole("combobox", { name: "Go to an item" })
        .pressSequentially("glove");
      const options = page.locator("#jump-items").getByRole("option");
      await expect(options.first()).toContainText(/glove/i);
      return options.allInnerTexts();
    };
    try {
      await page.goto(`${url}/about`);
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        if (navigator.serviceWorker.controller) return;
        await new Promise((resolve) =>
          navigator.serviceWorker.addEventListener("controllerchange", resolve),
        );
      });
      // this one is saved
      await page.reload();
      const found = await search();
      await expect
        .poll(() =>
          page.evaluate(
            async () => !!(await caches.match("/api/v2/pages/summary")),
          ),
        )
        .toBe(true);
      server.kill();
      await page.reload();
      expect(await search()).toEqual(found);
    } finally {
      server.kill();
    }
  });

  test("Summary leads to Items, also without a connection", async ({
    page,
  }) => {
    test.skip(isDevServer, "needs the build");
    const { server, url } = await startServer();
    try {
      await page.goto(url);
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        if (navigator.serviceWorker.controller) return;
        await new Promise((resolve) =>
          navigator.serviceWorker.addEventListener("controllerchange", resolve),
        );
      });
      const open = async () => {
        await page.goto(`${url}/summary`);
        await expect(page).toHaveURL(/\/items\?sort=search_item_timestamp/);
        await expect(page.locator("tbody tr")).toHaveCount(20);
      };
      await open();
      await expect
        .poll(() =>
          page.evaluate(async () => !!(await caches.match(location.href))),
        )
        .toBe(true);
      server.kill();
      await open();
    } finally {
      server.kill();
    }
  });
});
