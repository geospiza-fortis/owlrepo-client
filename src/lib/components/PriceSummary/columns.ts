import { pickBy } from "lodash-es";
import { percentFormatter, shortFormatter } from "#lib/utils.js";
import { daysSinceUpdate } from "#lib/age.js";
import { toSlug } from "#lib/slug.js";

// Items without a value are last in both directions, like on the Items page
const sortNumbers = {
  sorter: "number",
  sorterParams: { alignEmptyValues: "bottom" },
};

const columns = [
  {
    title: "Item",
    field: "search_item",
    formatter: "link",
    formatterParams: {
      url: (cell: { getValue(): string }) =>
        `/items/${toSlug(cell.getValue())}`,
    },
    headerTooltip:
      "The name of the item that was searched using the Owl of Minerva.",
  },
  {
    title: "Updated",
    field: "search_item_timestamp",
    formatter: "datetime",
    formatterParams: {
      outputFormat: "YYYY-MM-DD",
    },
    headerTooltip: "The date of the owl search upload (YYYY-MM-DD).",
  },
  {
    title: "Uploads",
    field: "n_owled",
    ...sortNumbers,
    headerVertical: true,
    headerTooltip: "The number of distinct owl uploads.",
  },
  {
    title: "Results",
    field: "search_results",
    ...sortNumbers,
    headerVertical: true,
    headerTooltip:
      "The number of search results for the most recent owl search for this item.",
  },
  {
    title: "Bundle",
    field: "sum_bundle",
    ...sortNumbers,
    headerVertical: true,
    headerTooltip:
      "The sum of all item bundles. This field may be unreliable due to overlapping text from the price.",
  },
  {
    title: "min",
    field: "p0",
    ...sortNumbers,
    formatter: shortFormatter,
    align: "right",
    headerTooltip: "The minimum price in the cleaned search results.",
  },
  {
    title: "p25",
    field: "p25",
    ...sortNumbers,
    formatter: shortFormatter,
    align: "right",
    headerTooltip:
      "The 25th percentile AKA the 1st quartile. This is the price that is greater than 25% of prices.",
  },
  {
    title: "median",
    field: "p50",
    ...sortNumbers,
    formatter: shortFormatter,
    align: "right",
    headerTooltip:
      "The 50th percentile AKA the median. This is the price that middle value if all prices are sorted.",
  },
  {
    title: "average",
    field: "mean",
    ...sortNumbers,
    formatter: shortFormatter,
    align: "right",
    headerTooltip: "The average price of the cleaned search results.",
  },
  {
    title: "std",
    field: "std",
    ...sortNumbers,
    formatter: shortFormatter,
    align: "right",
    headerTooltip: "The standard deviation of the cleaned search results.",
  },
  {
    title: "Valid",
    field: "percent_complete",
    ...sortNumbers,
    formatter: percentFormatter,
    headerVertical: true,
    headerTooltip:
      "The share of search results that were read. It is more than 100% if more rows were read than the search reported.",
  },
];

function transform<T extends { search_item_timestamp: string }>(data: T[]) {
  // a few fields for plots too
  const fields = ["p0", "p75", "p100", ...columns.map((row) => row.field)];
  return data.map((obj) => ({
    ...pickBy(obj, (_, key) => fields.includes(key)),
    days_since_update: daysSinceUpdate(obj.search_item_timestamp),
  }));
}

export { columns, transform };
