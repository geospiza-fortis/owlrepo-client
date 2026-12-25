import {
  median,
  medianAbsoluteDeviation,
  min,
  quantile,
  max,
  mean,
  standardDeviation,
} from "simple-statistics";
import { isNumber, type Missing } from "./missing.js";

/** The prices of one owl search, without outliers. */
export interface PriceSummary {
  search_item: string;
  search_item_timestamp: string;
  search_results: number;
  sum_bundle: number | null;
  /** the share of the search results that were read */
  percent_complete: number;
  p0: number | null;
  p25: number | null;
  p50: number | null;
  p75: number | null;
  p100: number | null;
  mean: number | null;
  std: number | null;
  num_outlier?: number;
  /** the upload that it is from */
  task_id?: string;
}

/** The latest search of an item, and how often it was searched. */
export interface IndexedItem extends PriceSummary {
  n_owled: number;
}

// https://eurekastatistics.com/using-the-median-absolute-deviation-to-find-outliers/
export function calculateModifiedZScore(
  data: number[],
  constant = 2 * Math.sqrt(3),
): number[] {
  const med = median(data);
  const mad = constant * medianAbsoluteDeviation(data);
  return data.map((item) => Math.abs(item - med) / mad);
}

/** Drop missing prices, then outliers. */
export function dropOutliers(
  prices: (number | Missing)[],
  cutoff = 3,
): number[] {
  return dropOutliersBy(prices.filter(isNumber), (price) => price, cutoff);
}

/**
 * Drop the items whose value is an outlier, based on the median absolute
 * deviation. This returns all items if there would be none left.
 */
export function dropOutliersBy<T>(
  items: T[],
  value: (item: T) => number,
  cutoff = 3,
): T[] {
  if (items.length < 2) return items;
  const scores = calculateModifiedZScore(items.map(value));
  const filtered = items.filter((_, index) => scores[index] < cutoff);
  return filtered.length > 0 ? filtered : items;
}

/** Describe the prices that were read. Without any, only the count has a value. */
export function generateSummary(
  values: (number | Missing)[],
): { key: string; value: number | null }[] {
  const prices = values.filter(isNumber);
  if (!prices.length) {
    return ["count", "min", "p25", "p50", "p75", "max", "mean", "stddev"].map(
      (key) => ({ key, value: key === "count" ? 0 : null }),
    );
  }
  return [
    { key: "count", value: prices.length },
    { key: "min", value: min(prices) },
    { key: "p25", value: quantile(prices, 0.25) },
    { key: "p50", value: quantile(prices, 0.5) },
    { key: "p75", value: quantile(prices, 0.75) },
    { key: "max", value: max(prices) },
    { key: "mean", value: mean(prices) },
    { key: "stddev", value: standardDeviation(prices) },
  ];
}

/** The searches of an item of which enough results were read. */
export function validSearches<T extends PriceSummary>(
  history: T[],
  searchItem: string,
): T[] {
  return history.filter(
    (item) => item.search_item === searchItem && item.percent_complete > 0.6,
  );
}

/**
 * The search that the price of an item is from, as on Home and Items. The
 * newest one if none has a price.
 * @param history the newest first
 */
export function latestSearch<T extends PriceSummary>(
  history: T[],
  searchItem: string,
): T {
  const valid = validSearches(history, searchItem);
  return valid.find((item) => isNumber(item.p50)) ?? history[0];
}

/**
 * The highest price that a chart shows at first, or null to show everything. A
 * single misread price can be thousands of times higher than the others, so do
 * not let the maximum decide.
 */
export function typicalLimit(
  items: Pick<PriceSummary, "p75" | "p100">[],
): number | null {
  const p75 = items.map((item) => item.p75).filter(isNumber);
  const p100 = items.map((item) => item.p100).filter(isNumber);
  if (!p75.length || !p100.length) return null;
  const typical = 1.5 * Math.max(...p75);
  const highest = Math.max(...p100);
  return highest > typical ? typical : null;
}
