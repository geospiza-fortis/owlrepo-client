import { test, expect } from "@playwright/test";
import { decode } from "../../src/lib/components/explore/share.ts";
import { COLUMNS, EXAMPLES, TABLES } from "../../src/lib/sql-guide.ts";

const PAGE = "/about/assistants";

test("About leads to the guide, which has all of the SQL", async ({ page }) => {
  await page.goto("/about");
  await page.getByText("Can I ask my AI assistant about prices?").click();
  await page.getByRole("link", { name: "how to connect it" }).click();
  await expect(page).toHaveURL(PAGE);
  const main = page.locator("main");
  await expect(main).toContainText("https://owlrepo.com/mcp");
  const names = main.locator("details th");
  await expect(names).toHaveText([...TABLES, ...COLUMNS].map(([name]) => name));
  const links = main.getByText("Open this on Explore");
  await expect(links).toHaveCount(EXAMPLES.length);
  for (const [i, { sql }] of EXAMPLES.entries()) {
    const href = await links.nth(i).getAttribute("href");
    expect(decode(new URL(href, "http://x").hash)).toMatchObject({ sql });
  }
});

test("an assistant gets the same SQL", async ({ request }) => {
  const response = await request.post("/mcp", {
    data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
  });
  const { result } = await response.json();
  const { description } = result.tools.find(({ name }) => name === "run_sql");
  for (const [name, text] of [...TABLES, ...COLUMNS])
    expect(description).toContain(`- ${name}: ${text}`);
  for (const { sql } of EXAMPLES) expect(description).toContain(sql);
});

for (const { name } of EXAMPLES)
  test(`the example works on Explore: ${name}`, async ({ page }) => {
    await page.goto(PAGE);
    await page.getByText(`Example: ${name}`).click();
    await page.getByRole("link", { name: "Open this on Explore" }).click();
    await expect(page.getByText(/^\d+ rows?/).first()).toBeVisible({
      timeout: 50_000,
    });
  });

test("the columns are the ones of the data", async ({ request }) => {
  const known = COLUMNS.flatMap(([name]) => name.split(", "));
  for (const [path, missing] of [
    ["search_item_index", []],
    ["search_item_listing", ["n_owled"]],
  ]) {
    const [row] = await (await request.get(`/api/v2/query/${path}`)).json();
    // the service for SQL leaves the key of the uploader out
    const columns = Object.keys(row).filter((x) => x !== "client_thumbprint");
    expect(columns.concat(missing).sort()).toEqual(known.sort());
  }
});
