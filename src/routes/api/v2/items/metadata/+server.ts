import { json } from "@sveltejs/kit";
import type { IndexedItem } from "$lib/prices.js";
import { toSlug } from "$lib/slug.js";
import type { RequestHandler } from "./$types";

type Metadata = Pick<IndexedItem, "search_item" | "search_item_timestamp"> & {
  slug: string;
};

let cache: Metadata[] | null = null;
let cacheExpires: string | null = null;

export const GET: RequestHandler = async ({ fetch }) => {
  const stale = !cacheExpires || new Date(cacheExpires).getTime() < Date.now();

  if (cache && !stale) {
    return json(cache);
  }

  const resp = await fetch("/api/v2/query/search_item_index");
  if (!resp.ok) {
    return json(
      { error: `GCS returned ${resp.status}` },
      { status: resp.status },
    );
  }

  const items: IndexedItem[] = await resp.json();

  const metadata = items.map((item) => ({
    slug: toSlug(item.search_item),
    search_item: item.search_item,
    search_item_timestamp: item.search_item_timestamp,
  }));

  cacheExpires = resp.headers.get("expires");
  cache = metadata;

  return json(metadata);
};
