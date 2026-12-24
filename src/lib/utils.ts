import numeral from "numeral";
import type { Missing } from "./missing.js";

/** The part of a Tabulator cell that is used here. */
interface Cell {
  getValue(): number | Missing;
}

function formatPrice(value: number | Missing): string {
  // numeral shows a missing value as 0
  if (value == null || Number.isNaN(value)) return "";
  // http://numeraljs.com/
  if (value < 1e6) {
    return numeral(value).format("0a");
  } else {
    return numeral(value).format("0.0a");
  }
}

function shortFormatter(cell: Cell): string {
  return formatPrice(cell.getValue());
}

// the share of search results that were read, which is more than 1 if the
// screenshots have more rows than the search reported
function formatPercent(value: number | Missing): string {
  if (value == null) return "";
  return value > 1 ? ">100%" : `${Math.round(value * 100)}%`;
}

function percentFormatter(cell: Cell): string {
  return formatPercent(cell.getValue());
}

/** The date and time of a screenshot, for example 2024-01-04 13:42. */
function formatTime(value: string | Missing): string {
  return String(value ?? "")
    .replace("T", " ")
    .slice(0, 16);
}

// when the response was last updated, in the time zone of the visitor
function lastModified(response: Response): string | null {
  const value = response.headers.get("last-modified");
  return value ? new Date(value).toLocaleString() : null;
}

export {
  formatPercent,
  formatPrice,
  formatTime,
  lastModified,
  percentFormatter,
  shortFormatter,
};
