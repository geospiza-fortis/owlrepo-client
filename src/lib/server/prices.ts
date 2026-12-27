import { groupBy, sumBy } from "lodash-es";
import { median } from "simple-statistics";
import { daysSinceUpdate } from "#lib/age.js";
import { isNumber } from "#lib/missing.js";
import { latestSearch, validSearches, type PriceSummary } from "#lib/prices.js";
import { toSlug } from "#lib/slug.js";
import { loadItems, type Item } from "./items.js";
import { getListings } from "./listings.js";
import { ToolError } from "./tool.js";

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
  min_age_days?: number;
  max_age_days?: number;
  min_listings?: number;
  limit?: number;
}

/** Find items like the page Items, with the price of their latest search. */
export async function searchItems(filter: ItemFilter, origin: string) {
  const { items, search } = await loadItems();
  const {
    text,
    min_price = -Infinity,
    max_price = Infinity,
    min_age_days = -Infinity,
    max_age_days = Infinity,
    min_listings = 0,
    limit = 20,
  } = filter;
  const hasPrice = min_price > -Infinity || max_price < Infinity;
  const isIncluded = (item: Item) => {
    const age = Math.max(0, daysSinceUpdate(item.search_item_timestamp));
    return (
      (!hasPrice || isNumber(item.p50)) &&
      (item.p50 ?? 0) >= min_price &&
      (item.p50 ?? 0) <= max_price &&
      age >= min_age_days &&
      age <= max_age_days &&
      item.search_results >= min_listings
    );
  };
  const found = (
    text ? search(text) : [...items].sort((a, b) => b.n_owled - a.n_owled)
  ).filter(isIncluded);
  return {
    total: found.length,
    items: found.slice(0, limit).map((item) => ({
      item: toName(item),
      slug: item.slug,
      url: `${origin}/items/${item.slug}`,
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
export async function getPriceHistory(period: Period, origin: string) {
  const { from = "", to = "9999", interval } = period;
  // people and assistants also try the name
  const slugs = [period.slug, toSlug(period.slug)];
  const pages = await Promise.all(slugs.map(getListings));
  const found = pages.findIndex((listings) => listings.length);
  if (found < 0) {
    const { search } = await loadItems();
    throw new ToolError(404, "There is no such item", {
      similar: search(period.slug.replaceAll("_", " "), 5).map((item) => ({
        item: toName(item),
        slug: item.slug,
      })),
    });
  }

  const newestFirst = pages[found].sort((a, b) =>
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
    slug: slugs[found],
    url: `${origin}/items/${slugs[found]}`,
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
