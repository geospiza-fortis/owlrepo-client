import { test, expect } from "@playwright/test";

test.describe("API proxy error handling", () => {
  test("query endpoint returns error JSON for nonexistent prefix", async ({
    request,
  }) => {
    const res = await request.get(
      "/api/v2/query/nonexistent_prefix_that_does_not_exist",
    );
    expect(res.status()).toBe(404);
    const body = await res.json();
    expect(body).toHaveProperty("error");
  });

  test("data endpoint returns error JSON for nonexistent task", async ({
    request,
  }) => {
    const res = await request.get("/api/v2/data/nonexistent-task-id/slim.json");
    expect(res.status()).toBe(404);
    const body = await res.json();
    expect(body).toHaveProperty("error");
  });
});

test.describe("API proxy query data", () => {
  const url = "/api/v2/query/search_item_index";

  for (const encoding of ["gzip", "identity"]) {
    test(`query endpoint returns cacheable JSON as ${encoding}`, async ({
      request,
    }) => {
      const res = await request.get(url, {
        headers: { "accept-encoding": encoding },
      });
      expect(res.status()).toBe(200);
      const headers = res.headers();
      expect(headers["content-type"]).toContain("application/json");
      expect(headers["content-encoding"]).toBe(
        encoding === "gzip" ? "gzip" : undefined,
      );
      expect(headers["cache-control"]).toMatch(/^public, max-age=\d+$/);
      expect(new Date(headers.expires).getTime()).toBeGreaterThan(Date.now());
      expect((await res.json())[0]).toHaveProperty("search_item");
    });
  }
});
