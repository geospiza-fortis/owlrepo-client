import { isNamed } from "#lib/missing.js";
import type { IndexedItem } from "#lib/prices.js";
import { toSlug } from "#lib/slug.js";
import type { RequestHandler } from "./$types";

type Metadata = Pick<IndexedItem, "search_item" | "search_item_timestamp"> & {
  slug: string;
};

let cache: Metadata[] | null = null;
let cacheExpires: string | null = null;

export const GET: RequestHandler = async ({ fetch }) => {
  const stale = !cacheExpires || new Date(cacheExpires).getTime() < Date.now();

  if (cache && !stale) {
    return Response.json(cache);
  }

  const resp = await fetch("/api/v2/query/search_item_index");
  if (!resp.ok) {
    return Response.json(
      { error: `GCS returned ${resp.status}` },
      { status: resp.status },
    );
  }

  const items = ((await resp.json()) as IndexedItem[]).filter(isNamed);

  const metadata = items.map((item) => ({
    slug: toSlug(item.search_item),
    search_item: item.search_item,
    search_item_timestamp: item.search_item_timestamp,
  }));

  cacheExpires = resp.headers.get("expires");
  cache = metadata;

  return Response.json(metadata);
};
