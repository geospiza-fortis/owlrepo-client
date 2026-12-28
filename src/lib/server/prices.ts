import { groupBy, sumBy } from "lodash-es";
import { median } from "simple-statistics";
import { daysSinceUpdate } from "#lib/age.js";
import { hasWords } from "#lib/item-search.js";
import { isNumber } from "#lib/missing.js";
import { latestSearch, validSearches, type PriceSummary } from "#lib/prices.js";
import { loadItems, type Item } from "./items.js";
import { getListings } from "./listings.js";
import { ToolError } from "./tool.js";
import type { Link } from "./tools.js";

/** The most searches in a price history. Longer ones have a row per month. */
const MAX_SEARCHES = 200;

// The names are read from pictures that anybody can upload
const toName = (item: { search_item: string }) =>
  item.search_item.slice(0, 100);
const toDate = (item: PriceSummary) =>
  item.search_item_timestamp?.slice(0, 10) ?? null;

/** A price is never without what tells how good it is. */
const toPrice = (item: PriceSummary) => ({
  date: toDate(item),
  listings: item.search_results,
  median: item.p50,
  typical_low: item.p25,
  typical_high: item.p75,
});

export interface ItemFilter {
  text?: string;
  min_price?: number;
  max_price?: number;
  max_age_days?: number;
  min_listings?: number;
  limit?: number;
}

/**
 * Find the items with all words, in any order, and the ones that people search
 * most are first. If there are none, this finds typos like the page Items.
 */
export async function searchItems(filter: ItemFilter, link: Link) {
  const { text = "", limit = 20 } = filter;
  const { min_price = -1, max_price = Infinity } = filter;
  const { max_age_days = Infinity, min_listings = 0 } = filter;
  const { items, search } = await loadItems();
  const named = items
    .filter((item) => hasWords(item.search_item, text))
    .sort((a, b) => b.n_owled - a.n_owled);
  // an item without a price only fits if nobody asks for a price
  const isIncluded = (item: Item) =>
    (item.p50 ?? -1) >= min_price &&
    (item.p50 ?? Infinity) <= max_price &&
    daysSinceUpdate(item.search_item_timestamp) <= max_age_days &&
    item.search_results >= min_listings;
  const found = (named.length ? named : search(text)).filter(isIncluded);
  return {
    total: found.length,
    items: found.slice(0, limit).map((item) => ({
      item: toName(item),
      slug: item.slug,
      url: link(`/items/${item.slug}`),
      ...toPrice(item),
    })),
  };
}

export interface Period {
  slug: string;
  from?: string;
  to?: string;
  interval?: string;
}

/** The searches of a month as one row, which one odd search does not change. */
function toMonth([month, searches]: [string, PriceSummary[]]) {
  const middle = (key: "p25" | "p50" | "p75") =>
    Math.round(median(searches.map((item) => item[key]).filter(isNumber)));
  return [
    month,
    searches.length,
    sumBy(searches, "search_results"),
    middle("p50"),
    middle("p25"),
    middle("p75"),
  ];
}

/** The past prices of an item, from the same searches as the chart of its page. */
export async function getPriceHistory(period: Period, link: Link) {
  const { slug, from = "", to = "9999", interval } = period;
  const listings = await getListings(slug);
  if (!listings.length) {
    const text = slug.replaceAll("_", " ");
    const { items } = await searchItems({ text, limit: 5 }, link);
    throw new ToolError(404, "There is no such item", { similar: items });
  }

  const newestFirst = listings.toSorted((a, b) =>
    b.search_item_timestamp.localeCompare(a.search_item_timestamp),
  );
  const name = newestFirst[0].search_item;
  const searches = validSearches(newestFirst, name).filter((item) => {
    const date = toDate(item) ?? "";
    return isNumber(item.p50) && date >= from && date <= to;
  });
  const isMonthly = interval
    ? interval === "month"
    : searches.length > MAX_SEARCHES;
  const prices = searches.slice(0, MAX_SEARCHES).map(toPrice);
  const months = groupBy(searches, (item) => toDate(item)?.slice(0, 7));
  return {
    item: toName(newestFirst[0]),
    slug,
    url: link(`/items/${slug}`),
    latest: toPrice(latestSearch(newestFirst, name)),
    interval: isMonthly ? "month" : "search",
    searches: searches.length,
    // the names only once, because assistants have to read all of it
    columns: isMonthly
      ? [
          "month",
          "searches",
          "listings",
          "median",
          "typical_low",
          "typical_high",
        ]
      : ["date", "listings", "median", "typical_low", "typical_high"],
    rows: isMonthly
      ? Object.entries(months).map(toMonth)
      : prices.map(Object.values<string | number | null>),
  };
}
