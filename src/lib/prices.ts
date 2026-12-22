import {
  median,
  medianAbsoluteDeviation,
  min,
  quantile,
  max,
  mean,
  standardDeviation,
} from "simple-statistics";

/** The prices of one owl search, without outliers. */
export interface PriceSummary {
  search_item: string;
  search_item_timestamp: string;
  search_results: number;
  sum_bundle: number;
  /** the share of the search results that were read */
  percent_complete: number;
  p0: number;
  p25: number;
  p50: number;
  p75: number;
  p100: number;
  mean: number;
  std: number;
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

export function dropOutliers(prices: number[], cutoff = 3): number[] {
  return dropOutliersBy(prices, (price) => price, cutoff);
}

export function generateSummary(
  prices: number[],
): { key: string; value: number }[] {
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
 * The highest price that a chart shows at first, or null to show everything. A
 * single misread price can be thousands of times higher than the others, so do
 * not let the maximum decide.
 */
export function typicalLimit(
  items: Pick<PriceSummary, "p75" | "p100">[],
): number | null {
  if (!items.length) return null;
  const typical = 1.5 * Math.max(...items.map((item) => item.p75));
  const highest = Math.max(...items.map((item) => item.p100));
  return highest > typical ? typical : null;
}
