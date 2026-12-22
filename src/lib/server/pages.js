import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { CORE_SCROLLS } from "$lib/scrolls.js";
import { toSlug } from "$lib/slug.js";
import { transform as transformGuide } from "../../routes/guide/index.js";
import { getCounts, getListings } from "./listings.js";
import { getQuery } from "./queries.js";
import { toEntry } from "./respond.js";

const decompress = promisify(gunzip);

const PRICES = ["p0", "p25", "p50", "p75", "p100", "mean", "std"];
const HOME_FIELDS = [
  "search_item",
  "search_item_timestamp",
  "search_results",
  "n_owled",
  ...PRICES,
];
const SUMMARY_FIELDS = [...HOME_FIELDS, "sum_bundle", "percent_complete"];
const HISTORY_FIELDS = [
  "search_item",
  "search_item_timestamp",
  "search_results",
  "sum_bundle",
  "percent_complete",
  ...PRICES,
];

const pick = (rows, fields) =>
  rows.map((row) => Object.fromEntries(fields.map((key) => [key, row[key]])));

async function getExport(name) {
  const entry = await getQuery(name);
  if (entry.status !== 200) throw new Error(`GCS returned ${entry.status}`);
  return entry;
}

const parse = async (entry) => JSON.parse(await decompress(entry.body));

// What each page shows. `sources` are the values that it is made from, and it
// is only made again if one of them changed.
const PAGES = {
  home: {
    sources: () =>
      Promise.all([
        getExport("search_item_index"),
        getExport("mllib_scrolls_category"),
      ]),
    async build([indexEntry, categoryEntry]) {
      const index = await parse(indexEntry);
      const category = await parse(categoryEntry);
      const shown = new Set(
        transformGuide(index, category).map((row) => row.search_item),
      );
      const items = index.filter((row) => shown.has(row.search_item));
      return { index: pick(items, HOME_FIELDS), category };
    },
  },
  summary: {
    sources: async () => [await getExport("search_item_index")],
    build: async ([entry]) => pick(await parse(entry), SUMMARY_FIELDS),
  },
  charts: {
    // the counts belong to the listings that are in use, which can be older
    // than the export
    sources: async () => {
      const { counts, source } = await getCounts();
      return [source, counts];
    },
    async build([, counts]) {
      const history = await Promise.all(
        CORE_SCROLLS.map((name) => getHistory(toSlug(name))),
      );
      return {
        history: history.flat(),
        items: counts.map(([search_item, num_owls]) => ({
          search_item,
          num_owls,
        })),
      };
    },
  },
};

/** Get the history of an item as it is shown in charts. */
export async function getHistory(slug) {
  return pick(await getListings(slug), HISTORY_FIELDS);
}

const cache = new Map();

/**
 * Get the data that a page shows, or null if there is no such page. It is made
 * once for each export.
 */
export async function getPage(name) {
  if (!Object.hasOwn(PAGES, name)) return null;
  const { sources, build } = PAGES[name];
  const current = await sources();

  const cached = cache.get(name);
  if (cached && current.every((source, i) => source === cached.sources[i])) {
    return cached.entry;
  }
  const entry = build(current).then((data) => toEntry(data, current[0]));
  cache.set(name, { sources: current, entry });
  // try again the next time
  entry.catch(() => cache.delete(name));
  return entry;
}
