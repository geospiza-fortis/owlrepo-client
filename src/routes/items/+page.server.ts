import { daysSinceUpdate } from "#lib/age.js";
import { loadItems, type Item } from "#lib/server/items.js";
import type { PageServerLoad } from "./$types";

const PAGE_SIZE = 20;

const time = (timestamp: string) => new Date(timestamp || 0).getTime();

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

export const load: PageServerLoad = async ({ url }) => {
  let items: Item[] = [];
  let search: (text: string) => Item[] = () => [];
  let failed = false;
  try {
    ({ items, search } = await loadItems());
  } catch (err) {
    console.error("could not load the items", err);
    failed = true;
  }

  const q = url.searchParams.get("q") || url.searchParams.get("keyword") || "";
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const chosen = SORTABLE_FIELDS.find(
    (field) => field === url.searchParams.get("sort"),
  );
  const sort = chosen ?? DEFAULT_SORT;
  const dir = url.searchParams.get("dir") === "asc" ? "asc" : DEFAULT_DIR;

  let filtered = items;

  if (q) {
    filtered = search(q);
  }

  // the best matches are first, unless people chose another order
  const byRelevance = !!q && !chosen;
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
  const paged = filtered.slice(start, start + PAGE_SIZE).map((item) => {
    const weeks = daysSinceUpdate(item.search_item_timestamp) / 7;
    return { ...item, olderThan: [6, 4, 2].find((age) => weeks > age) };
  });

  const lastModified = items.length > 0 ? items[0].search_item_timestamp : null;

  return {
    ownSearch: true,
    items: paged,
    q,
    page: safePage,
    totalPages,
    totalItems,
    lastModified,
    failed,
    // without these, the links to other pages keep the order of the search
    isChosen: !!chosen,
    sort: byRelevance ? undefined : sort,
    dir: byRelevance ? undefined : dir,
  };
};
