import { createSearch, sortLatest } from "#lib/item-search.js";
import { isNamed } from "#lib/missing.js";
import type { IndexedItem } from "#lib/prices.js";
import { toSlug } from "#lib/slug.js";
import { getExport, parse } from "./pages.js";
import type { Export } from "./queries.js";

export type Item = IndexedItem & { slug: string };

async function readItems(source: Export) {
  const index = (await parse<IndexedItem[]>(source)).filter(isNamed);
  const items: Item[] = sortLatest(
    index.map((item) => ({ ...item, slug: toSlug(item.search_item) })),
  );
  return { items, search: createSearch(items) };
}

let cached: { source: Export; result: ReturnType<typeof readItems> } | null =
  null;

/** All items with their latest price, and the search of the page Items. */
export async function loadItems() {
  const source = await getExport("search_item_index");
  if (cached?.source !== source) cached = { source, result: readItems(source) };
  return cached.result;
}
