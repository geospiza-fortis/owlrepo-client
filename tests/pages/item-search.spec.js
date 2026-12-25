import { test, expect } from "@playwright/test";
import { createSearch } from "../../src/lib/item-search.ts";
import { ABBREVIATIONS, IGNORED } from "../../src/lib/search-words.ts";

const NAMES = [
  "Scroll for Gloves for Magic Att. 60%",
  "Scroll for Gloves for ATT 60%",
  "Scroll for Gloves for ATT 10%",
  "Scroll for Gloves for ATT 100%",
  "Dark scroll for Claw for ATT 30%",
  "Scroll for Cape for DEX 60%",
  "Dark scroll for Earring for INT 30%",
  "Scroll for One-Handed Sword for ATT 60%",
  "Scroll for Pole-Arm for ATT 60%",
  "Speargrave (Polearm)",
  "White Scroll",
  "Newspaper Hat",
  "Yellow Snowshoes",
  "Lucky Charm",
  "Work Gloves",
];
// the first ones have more uploads
const items = NAMES.map((search_item, i) => ({
  search_item,
  search_item_timestamp: "2026-01-01T00:00:00",
  n_owled: 100 - i,
}));
const search = createSearch(items);
const find = (text) => search(text).map((item) => item.search_item);

test.describe("The search of items", () => {
  test("finds the beginnings of words in any order", () => {
    const gloves = [
      "Scroll for Gloves for ATT 60%",
      "Scroll for Gloves for ATT 10%",
      "Scroll for Gloves for ATT 100%",
      // has more uploads, but nobody asked for Magic Att.
      "Scroll for Gloves for Magic Att. 60%",
    ];
    for (const text of ["gloves att", "ATT glove", "gloves for att", "glo at"])
      expect(find(text).toSorted(), text).toEqual(gloves.toSorted());
    expect(find("gloves att")).toEqual(gloves);
    expect(find("60 gloves att")).toEqual([gloves[0], gloves[3]]);
    expect(find("gloves att 10%")).toEqual([gloves[1]]);
    expect(find("gloves magic")).toEqual([gloves[3]]);
    expect(find("cape dex")).toEqual(["Scroll for Cape for DEX 60%"]);
    expect(find("earrings int")).toEqual([
      "Dark scroll for Earring for INT 30%",
    ]);
  });

  test("knows abbreviations, and still finds the words themselves", () => {
    expect(find("gfa 10")).toEqual(["Scroll for Gloves for ATT 10%"]);
    expect(find("cfa 30")).toEqual(["Dark scroll for Claw for ATT 30%"]);
    expect(find("1h sword")).toEqual([
      "Scroll for One-Handed Sword for ATT 60%",
    ]);
    for (const text of ["matt", "m.att", "M.Att."])
      expect(find(text)).toEqual(["Scroll for Gloves for Magic Att. 60%"]);
    expect(find("luck")).toEqual(["Lucky Charm"]);
  });

  test("hides similar names if there are real matches", () => {
    expect(find("ws")).toEqual(["White Scroll"]);
    expect(find("newsp")).toEqual(["Newspaper Hat"]);
  });

  test("finds similar names if there is nothing else", () => {
    expect(find("snow shoes")).toEqual(["Yellow Snowshoes"]);
    expect(find("whitescroll")).toEqual(["White Scroll"]);
    expect(find("glvoes")).toHaveLength(5);
    expect(find("glvoes")[0]).toContain("Gloves");
    expect(find("zzzzqqq")).toEqual([]);
  });

  test("only finds names with the numbers that people typed", () => {
    for (const text of ["scroll 99", "glvoes 99", "whitescroll 60", "gfa 99"])
      expect(find(text), text).toEqual([]);
    expect(find("glvoes 10")).toEqual(["Scroll for Gloves for ATT 10%"]);
    for (const text of ["1h swrod", "1h swrod 60"])
      expect(find(text), text).toEqual([
        "Scroll for One-Handed Sword for ATT 60%",
      ]);
  });

  test("ignores what comes after 100 letters", () => {
    const cape = ["Scroll for Cape for DEX 60%"];
    expect(find("cape dex".padEnd(101) + "zzzzqqq")).toEqual(cape);
    expect(find("cape dex".padEnd(92) + "zzzzqqq")).toEqual([]);
  });

  test("finds names that are written as one word or two", () => {
    for (const text of ["polearm", "pole arm", "Pole-Arm"])
      expect(find(text), text).toEqual([
        "Scroll for Pole-Arm for ATT 60%",
        "Speargrave (Polearm)",
      ]);
  });

  test("finds each item with its whole name", () => {
    for (const name of NAMES) expect(find(name)[0]).toBe(name);
  });

  test("works without a text or a name", () => {
    for (const text of ["", "!?"]) expect(find(text)).toEqual([]);
    expect(find("for").length).toBeGreaterThan(5);
    const other = createSearch([{ ...items[0], search_item: null }]);
    expect(other("glove")).toEqual([]);
    expect(search("scroll", 2)).toHaveLength(2);
  });

  test("finds the short names of Home too", () => {
    const rows = [
      { ...items[0], category: "glove", stat: "m.att" },
      { ...items[1], category: "glove", stat: "att" },
      { ...items[7], category: "one-handed sword", stat: "att" },
    ];
    const home = createSearch(rows, (row) => `${row.category} ${row.stat}`);
    expect(home("glove m.att")).toEqual([rows[0]]);
    expect(home("gfa 60")).toEqual([rows[1], rows[0]]);
    expect(home("1h sword att")).toEqual([rows[2]]);
  });

  test("has a list of abbreviations that can work", () => {
    for (const [short, words] of Object.entries(ABBREVIATIONS)) {
      expect(short).toMatch(/^[a-z0-9]+$/);
      expect(words).toMatch(/^[a-z0-9]+( [a-z0-9]+)*$/);
      for (const word of words.split(" ")) expect(IGNORED).not.toContain(word);
    }
  });
});

test.describe("Searching", () => {
  const names = (page) => page.locator("tbody td:first-child");

  test("Items keeps the results in another order and on the next page", async ({
    page,
  }) => {
    await page.goto("/items", { waitUntil: "networkidle" });
    await page.getByLabel("Search items").fill("att scroll");
    await expect(page).toHaveURL("/items?q=att+scroll");
    const count = await page.getByRole("status").innerText();
    expect(parseInt(count)).toBeGreaterThan(20);
    const expectMatches = async () => {
      await expect(page.getByRole("status")).toHaveText(count);
      for (const name of await names(page).allInnerTexts())
        expect(name).toMatch(/scroll.* att/i);
    };
    await expectMatches();
    await page.getByRole("link", { name: "Newest first" }).click();
    await expect(page).toHaveURL(/q=att\+scroll&sort=search_item_timestamp/);
    await expectMatches();
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(/q=att\+scroll&page=2/);
    await expectMatches();
    await page.getByRole("link", { name: "median" }).click();
    await expect(page).toHaveURL(/q=att\+scroll&sort=p50/);
    await expectMatches();
  });

  test("Home finds abbreviations and typos", async ({ page }) => {
    await page.goto("/");
    const rows = page.locator(".guide [data-item]");
    await expect(rows.first()).toBeVisible();
    for (const text of ["gfa", "glvoes", "gloves"]) {
      await page.locator("#search-box").fill(text);
      await expect(rows.first()).toHaveAttribute("data-item", /glove/i);
      for (const row of await rows.all())
        await expect(row).toHaveAttribute("data-item", /glove/i);
    }
  });
});
