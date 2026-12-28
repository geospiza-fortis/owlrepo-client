import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { CORE_SCROLLS } from "#lib/scrolls.js";
import { toSlug } from "#lib/slug.js";
import {
  transform as transformGuide,
  type CategorizedScroll,
} from "#lib/guide.js";
import { getListings, loadListings } from "./listings.js";
import { max, orderBy } from "lodash-es";
import { isNamed, isNumber } from "#lib/missing.js";
import type { IndexedItem, PriceSummary } from "#lib/prices.js";
import { getQuery, isExport, type Export } from "./queries.js";
import { toEntry, type Entry } from "./respond.js";

const decompress = promisify(gunzip);

const PRICES = ["p0", "p25", "p50", "p75", "p100", "mean", "std"] as const;
const HOME_FIELDS = [
  "search_item",
  "search_item_timestamp",
  "search_results",
  "n_owled",
  ...PRICES,
] as const;
const SUMMARY_FIELDS = [
  ...HOME_FIELDS,
  "sum_bundle",
  "percent_complete",
] as const;
const HISTORY_FIELDS = [
  "search_item",
  "search_item_timestamp",
  "search_results",
  "sum_bundle",
  "percent_complete",
  ...PRICES,
] as const;

const pick = <T, K extends keyof T>(rows: T[], fields: readonly K[]) =>
  rows.map(
    (row) =>
      Object.fromEntries(fields.map((key) => [key, row[key]])) as Pick<T, K>,
  );

export async function getExport(name: string): Promise<Export> {
  const entry = await getQuery(name);
  if (!isExport(entry)) throw new Error(`GCS returned ${entry.status}`);
  return entry;
}

export async function parse<T>(entry: Export): Promise<T> {
  return JSON.parse((await decompress(entry.body)).toString());
}

/** The items with the highest values, like the SQL in questions.ts. */
function getTop(
  index: IndexedItem[],
  key: "search_results" | "search_item_timestamp" | "p50",
  isIncluded: (row: IndexedItem) => boolean = () => true,
) {
  const top = orderBy(
    index.filter((row) => isNumber(row.p50) && isIncluded(row)),
    [(row) => row[key] ?? "", "search_item"],
    ["desc", "asc"],
  ).slice(0, 20);
  return {
    columns: ["item", "median", "results", "updated"],
    rows: top.map((row) => [
      row.search_item,
      row.p50,
      row.search_results,
      row.search_item_timestamp?.slice(0, 10) ?? null,
    ]),
  };
}

const isScroll = (row: IndexedItem) => /scroll/i.test(row.search_item);

/** Scrolls last searched 28 to 365 days before the newest search of all items. */
function getWorthUploading(index: IndexedItem[]) {
  // the times are in UTC, and without one this is not a number
  const getDay = (row: IndexedItem) =>
    Date.parse(row.search_item_timestamp?.slice(0, 10)) / (24 * 3600_000);
  const newest = max(index.map(getDay)) ?? NaN;
  return getTop(index, "p50", (row) => {
    const age = newest - getDay(row);
    return (
      isScroll(row) &&
      age >= 28 &&
      age <= 365 &&
      (row.search_results ?? 0) > 8 &&
      (row.p25 ?? 0) > 350_000
    );
  });
}

/** What a page shows. `source` decides until when it can be cached. */
interface PageData {
  source: Export;
  data: unknown;
}

/**
 * Make the data only once for each combination of sources, which are the values
 * that it is made from.
 */
function oncePerExport<S extends [Export, ...unknown[]]>(
  getSources: () => Promise<S>,
  build: (...sources: S) => Promise<PageData>,
): () => Promise<Entry> {
  let cached: { sources: S; entry: Promise<Entry> } | null = null;

  return async () => {
    const sources = await getSources();
    if (cached && sources.every((x, i) => x === cached?.sources[i])) {
      return cached.entry;
    }
    const entry = build(...sources).then(({ data, source }) =>
      toEntry(data, source),
    );
    cached = { sources, entry };
    // try again the next time
    entry.catch(() => (cached = null));
    return entry;
  };
}

const fromIndex = (build: (index: IndexedItem[]) => unknown) =>
  oncePerExport(
    async () => [await getExport("search_item_index")],
    async (source) => ({ source, data: build(await parse(source)) }),
  );

const PAGES: Record<string, () => Promise<Entry>> = {
  home: oncePerExport(
    () =>
      Promise.all([
        getExport("search_item_index"),
        getExport("mllib_scrolls_category"),
      ]),
    async (source, categorySource) => {
      const index = (await parse<IndexedItem[]>(source)).filter(isNamed);
      const category = await parse<CategorizedScroll[]>(categorySource);
      const shown = new Set(
        transformGuide(index, category).map((row) => row.search_item),
      );
      const items = index.filter((row) => shown.has(row.search_item));
      return { source, data: { index: pick(items, HOME_FIELDS), category } };
    },
  ),
  summary: fromIndex((index) => pick(index.filter(isNamed), SUMMARY_FIELDS)),
  charts: oncePerExport(
    // the counts belong to the listings that are in use, which can be older
    // than the export
    async () => {
      const { counts, source } = await loadListings();
      return [source, counts] as [typeof source, typeof counts];
    },
    async (source, counts) => {
      const history = await Promise.all(
        CORE_SCROLLS.map((name) => getHistory(toSlug(name))),
      );
      const items = counts.map(([search_item, num_owls]) => ({
        search_item,
        num_owls,
      }));
      return { source, data: { history: history.flat(), items } };
    },
  ),
  // always the same item, as an example
  about: fromIndex((index) => {
    const example = index.find((row) => row.search_item === CORE_SCROLLS[0]);
    if (!example) throw new Error("there is no example");
    return pick([example], PRICES)[0];
  }),
  // the answers to questions of Explore, by their ID in questions.ts
  "scroll-prices": fromIndex((index) =>
    getTop(index, "search_item_timestamp", isScroll),
  ),
  "worth-uploading": fromIndex(getWorthUploading),
  "most-results": fromIndex((index) => getTop(index, "search_results")),
  uploads: oncePerExport(
    async () => [(await loadListings()).source],
    async (source) => {
      const { uploads: rows } = await loadListings();
      return { source, data: { columns: ["month", "uploads", "items"], rows } };
    },
  ),
};

/** Get the history of an item as it is shown in charts. */
export async function getHistory(
  slug: string,
): Promise<Pick<PriceSummary, (typeof HISTORY_FIELDS)[number]>[]> {
  return pick(await getListings(slug), HISTORY_FIELDS);
}

/** Get the data that a page shows, or null if there is no such page. */
export async function getPage(name: string): Promise<Entry | null> {
  return Object.hasOwn(PAGES, name) ? PAGES[name]() : null;
}
