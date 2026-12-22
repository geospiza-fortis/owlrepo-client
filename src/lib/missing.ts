import type { PriceSummary } from "./prices.js";

// This is not in prices.ts, because Home does not need the statistics library

/** A field that could not be read from a screenshot is missing, not 0. */
export type Missing = null | undefined;

/** Whether a value was read. */
export function isNumber(value: number | Missing): value is number {
  return typeof value === "number" && !Number.isNaN(value);
}

/** Whether a name was read. */
export function isNamed(item: { search_item?: string | null }): boolean {
  return !!item.search_item;
}

/** The box plot of a summary, or nothing if its prices are missing. */
export function summaryBox(
  item: Pick<PriceSummary, "search_item" | "p50"> & Partial<PriceSummary>,
) {
  if (!isNumber(item.p50)) return [];
  const value = (x: number | Missing) =>
    isNumber(x) ? [x.toPrecision(2)] : undefined;
  return [
    {
      type: "box",
      name: item.search_item,
      q1: value(item.p25),
      median: value(item.p50),
      q3: value(item.p75),
      lowerfence: value(item.p0),
      upperfence: value(item.p100),
      mean: value(item.mean),
      sd: value(item.std),
      orientation: "h",
    },
  ];
}
