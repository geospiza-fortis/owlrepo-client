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
