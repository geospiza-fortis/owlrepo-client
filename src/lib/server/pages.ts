import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { CORE_SCROLLS } from "#lib/scrolls.js";
import { toSlug } from "#lib/slug.js";
import { transform as transformGuide } from "../../routes/guide/index.js";
import { getCounts, getListings } from "./listings.js";
import { isNamed } from "#lib/missing.js";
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

async function getExport(name: string): Promise<Export> {
  const entry = await getQuery(name);
  if (!isExport(entry)) throw new Error(`GCS returned ${entry.status}`);
  return entry;
}

async function parse<T>(entry: Export): Promise<T> {
  return JSON.parse((await decompress(entry.body)).toString());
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

const PAGES: Record<string, () => Promise<Entry>> = {
  home: oncePerExport(
    () =>
      Promise.all([
        getExport("search_item_index"),
        getExport("mllib_scrolls_category"),
      ]),
    async (source, categorySource) => {
      const index = (await parse<IndexedItem[]>(source)).filter(isNamed);
      const category = await parse<{ name: string }[]>(categorySource);
      const shown = new Set(
        transformGuide(index, category).map(
          (row: IndexedItem) => row.search_item,
        ),
      );
      const items = index.filter((row) => shown.has(row.search_item));
      return { source, data: { index: pick(items, HOME_FIELDS), category } };
    },
  ),
  summary: oncePerExport(
    async () => [await getExport("search_item_index")],
    async (source) => {
      const index = (await parse<IndexedItem[]>(source)).filter(isNamed);
      return { source, data: pick(index, SUMMARY_FIELDS) };
    },
  ),
  charts: oncePerExport(
    // the counts belong to the listings that are in use, which can be older
    // than the export
    async () => {
      const { counts, source } = await getCounts();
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
