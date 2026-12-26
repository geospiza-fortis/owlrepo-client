import type { Component } from "svelte";
import CoreScrolls from "./CoreScrolls.svelte";
import type { ChartConfig } from "./share.js";

export interface Question {
  name: string;
  /** Its name in the address, which makes it a button of the page. Never change it. */
  id?: string;
  /** What it shows, in one line */
  description?: string;
  sql: string;
  /** Whether the server has the answer, which saves the download of DuckDB. */
  isFast?: boolean;
  chart: ChartConfig;
  /** Shown instead of the results. The SQL is only an example then. */
  view?: Component;
}

/**
 * Everything that Explore can show, the first one at the start. The ones without
 * an ID are only examples for people who write SQL.
 */
export const questions: Question[] = [
  {
    name: "Core scrolls",
    id: "core-scrolls",
    description:
      "The latest price of scrolls that many people trade. The line is the median, the band the typical range.",
    view: CoreScrolls,
    sql: `SELECT search_item, p50 AS median, search_results
FROM items
WHERE p50 IS NOT NULL
ORDER BY p50 DESC
LIMIT 20`,
    chart: { type: "bar", x: "search_item", y: "median", color: null },
  },
  {
    name: "Latest scroll prices",
    id: "scroll-prices",
    description:
      "The scrolls that were searched last, with their median price.",
    sql: `-- Latest scroll prices
SELECT search_item AS item,
  p50 AS median,
  search_results AS results,
  search_item_timestamp::DATE AS updated
FROM items
WHERE search_item ILIKE '%scroll%'
  AND p50 IS NOT NULL
ORDER BY search_item_timestamp DESC, item
LIMIT 20`,
    isFast: true,
    chart: { type: "bar", x: "item", y: "median", color: null },
  },
  {
    name: "Worth uploading",
    id: "worth-uploading",
    description:
      "Valuable scrolls whose last uploaded search is four weeks to a year old. New uploads of these help the most.",
    sql: `-- Worth uploading
-- Scrolls last searched 28 to 365 days
-- before the newest search of all items
SELECT search_item AS item,
  p50 AS median,
  search_results AS results,
  search_item_timestamp::DATE AS updated
FROM items, (
  SELECT MAX(search_item_timestamp::DATE)
    AS newest
  FROM items)
WHERE search_item ILIKE '%scroll%'
  AND search_item_timestamp::DATE
    BETWEEN newest - 365 AND newest - 28
  AND search_results > 8
  AND p25 > 350000
  AND p50 IS NOT NULL
ORDER BY p50 DESC, item
LIMIT 20`,
    isFast: true,
    chart: { type: "bar", x: "item", y: "median", color: null },
  },
  {
    name: "Price history of one item",
    sql: `-- Price history of one item
-- All uploaded observations over time
-- listing = per-upload rows
-- items = latest snapshot only
SELECT mean, search_results,
  search_item_timestamp
FROM listing
WHERE search_item
  = 'Scroll for Overall Armor for INT 60%'
ORDER BY search_item_timestamp DESC`,
    chart: {
      type: "scatter",
      x: "search_item_timestamp",
      y: "mean",
      color: null,
    },
  },
  {
    name: "Biggest price differences",
    sql: `-- Biggest price differences
-- Widest gap between min and max price
-- High spread = price uncertainty
SELECT search_item, mean,
  p0 AS min_price,
  p100 AS max_price,
  (p100 - p0) AS spread
FROM items
WHERE mean IS NOT NULL
  AND p0 IS NOT NULL
  AND p100 IS NOT NULL
ORDER BY spread DESC
LIMIT 25`,
    chart: { type: "bar", x: "search_item", y: "spread", color: null },
  },
  {
    name: "Uploads per month",
    id: "uploads",
    description: "How many searches people uploaded, and of how many items.",
    sql: `-- Uploads per month
-- Monthly upload volume and coverage
-- ::VARCHAR shows the month as text
SELECT DATE_TRUNC('month',
  search_item_timestamp::TIMESTAMP
)::DATE::VARCHAR AS month,
  COUNT(*) AS uploads,
  COUNT(DISTINCT search_item)
    AS items
FROM listing
WHERE search_item_timestamp IS NOT NULL
GROUP BY month
ORDER BY month`,
    isFast: true,
    chart: { type: "line", x: "month", y: "uploads", color: null },
  },
  {
    name: "Most results in a search",
    id: "most-results",
    description: "The items with the most shops in their latest search.",
    sql: `-- Most results in a search
SELECT search_item AS item,
  p50 AS median,
  search_results AS results,
  search_item_timestamp::DATE AS updated
FROM items
WHERE p50 IS NOT NULL
ORDER BY search_results DESC, item
LIMIT 20`,
    isFast: true,
    chart: { type: "bar", x: "item", y: "results", color: null },
  },
];

/** For people who write SQL, and for AI. */
export const examples = questions.filter(({ view }) => !view);
