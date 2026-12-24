import Fuse from "fuse.js";
import { isNamed } from "#lib/missing.js";
import type { IndexedItem } from "#lib/prices.js";
import { toSlug } from "#lib/slug.js";
import type { PageServerLoad } from "./$types";

const PAGE_SIZE = 20;

type Item = IndexedItem & { slug: string };

let cache: Item[] | null = null;
let cacheExpires: string | null = null;

const time = (timestamp: string) => new Date(timestamp || 0).getTime();

async function fetchIndex(fetch: typeof globalThis.fetch): Promise<Item[]> {
  const stale = !cacheExpires || new Date(cacheExpires).getTime() < Date.now();

  if (cache && !stale) {
    return cache;
  }

  const resp = await fetch("/api/v2/query/search_item_index");
  if (!resp.ok) throw new Error(`the index returned ${resp.status}`);

  const items = ((await resp.json()) as IndexedItem[]).filter(isNamed);
  const augmented = items
    .map((item) => ({
      ...item,
      slug: toSlug(item.search_item),
    }))
    .sort(
      (a, b) => time(b.search_item_timestamp) - time(a.search_item_timestamp),
    );

  cacheExpires = resp.headers.get("expires");
  cache = augmented;

  return augmented;
}

const SORTABLE_FIELDS = [
  "search_item_timestamp",
  "search_item",
  "n_owled",
  "search_results",
  "p0",
  "p25",
  "p50",
  "mean",
  "p100",
] as const;
type SortField = (typeof SORTABLE_FIELDS)[number];

const DEFAULT_SORT: SortField = "n_owled";
const DEFAULT_DIR = "desc";

export const load: PageServerLoad = async ({ fetch, url }) => {
  let items: Item[] = [];
  let failed = false;
  try {
    items = await fetchIndex(fetch);
  } catch (err) {
    console.error("could not load the items", err);
    failed = true;
  }

  const q = url.searchParams.get("q") || url.searchParams.get("keyword") || "";
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const sort =
    SORTABLE_FIELDS.find((field) => field === url.searchParams.get("sort")) ??
    DEFAULT_SORT;
  const dir = url.searchParams.get("dir") === "asc" ? "asc" : DEFAULT_DIR;

  let filtered = items;

  if (q) {
    const fuse = new Fuse(items, {
      keys: ["search_item"],
      threshold: 0.3,
    });
    filtered = fuse.search(q).map((result) => result.item);
  }

  // Apply sort (override Fuse relevance order when explicit sort requested)
  const hasExplicitSort = url.searchParams.has("sort");
  const byRelevance = !!q && !hasExplicitSort;
  if (!byRelevance) {
    filtered = [...filtered].sort((a, b) => {
      let cmp: number;
      if (sort === "search_item_timestamp") {
        cmp = time(a[sort]) - time(b[sort]);
      } else if (sort === "search_item") {
        cmp = a[sort].localeCompare(b[sort]);
      } else {
        const x = a[sort];
        const y = b[sort];
        // missing values come last in both directions
        if (x == null || y == null) {
          return Number(x == null) - Number(y == null);
        }
        cmp = x - y;
      }
      return dir === "asc" ? cmp : -cmp;
    });
  }

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const start = (safePage - 1) * PAGE_SIZE;
  const paged = filtered.slice(start, start + PAGE_SIZE);

  const lastModified = items.length > 0 ? items[0].search_item_timestamp : null;

  return {
    items: paged,
    q,
    page: safePage,
    totalPages,
    totalItems,
    lastModified,
    failed,
    // without these, the links to other pages keep the order of the search
    sort: byRelevance ? undefined : sort,
    dir: byRelevance ? undefined : dir,
  };
};
