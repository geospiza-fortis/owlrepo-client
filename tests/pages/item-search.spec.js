import { test, expect } from "@playwright/test";
import { createSearch } from "../../src/lib/item-search.ts";

const search = createSearch(
  [
    "Dark Scroll for Gloves for Magic ATT 30%",
    "Scroll for Gloves for ATT 60%",
    "Scroll for Cape for INT 60%",
    "Dark Scroll for Cape for INT 30%",
    "Scroll for Cape for INT 100%",
    "Scroll for Cape for INT 10%",
    "[Mastery Book 20] Triple Throw",
    "Scroll for Bow for ATT 60%",
    "Bow",
    "New Year's Lion Body",
  ].map((search_item) => ({ search_item, search_item_timestamp: "" })),
);
const names = (q, limit) => search(q, limit).map((row) => row.search_item);

test("matches words in any order, including book levels and scroll percentages", () => {
  expect(names("bow att")).toEqual(["Scroll for Bow for ATT 60%"]);
  expect(names("triple throw 20")).toEqual(["[Mastery Book 20] Triple Throw"]);
  expect(names("cape for int 30")).toEqual([
    "Dark Scroll for Cape for INT 30%",
  ]);
  expect(names("cape int 10%")).toEqual(["Scroll for Cape for INT 10%"]);
});

test("keeps the best match first before limiting suggestions", () => {
  expect(names("bow", 1)).toEqual(["Bow"]);
  expect(names("gloves for att", 1)).toEqual(["Scroll for Gloves for ATT 60%"]);
  expect(names("cape", 2)).toEqual(names("cape").slice(0, 2));
});

test("falls back to typos without matching arbitrary extra letters", () => {
  expect(names("triple thriw")).toContain("[Mastery Book 20] Triple Throw");
  expect(names("bodygudard")).toEqual([]);
  expect(names("  ")).toEqual([]);
});
