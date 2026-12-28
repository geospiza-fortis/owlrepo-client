// What people and assistants need to write SQL. The description of the tool
// run_sql and the page /about/assistants are made from this.

export const TABLES = [
  ["items", "The latest search of each item, one row per item"],
  ["listing", "All searches of players since 2020"],
];

export const COLUMNS = [
  ["search_item", "The name of the item"],
  ["search_item_timestamp", "When it was searched, in UTC"],
  ["search_results", "Number of listings"],
  ["search_results_captured", "Number of listings that were read"],
  ["p50", "Median price in mesos, NULL if none was read"],
  ["p25, p75", "Typical range of the prices"],
  [
    "p0, p100",
    "Lowest and highest price. The highest can be thousands of times too high.",
  ],
  ["mean, std", "Average and standard deviation of the prices"],
  ["sum_bundle", "Number of items in all listings"],
  ["num_outlier", "Number of prices that were left out"],
  [
    "percent_complete",
    "Share of the listings that were read. In listing, only trust rows above 0.6.",
  ],
  ["task_id", "The upload, shown on /listing/<task_id>"],
  ["n_owled", "Only in items: how often it was searched"],
];

/** tests/pages/assistants.spec.js runs these on Explore. */
export const EXAMPLES = [
  {
    name: "Price changes between two months",
    sql: `WITH monthly AS (
  SELECT search_item, median(p50) AS median, sum(search_results) AS listings,
    strftime(search_item_timestamp::DATE, '%Y-%m') AS month
  FROM listing WHERE percent_complete > 0.6 GROUP BY ALL
)
SELECT search_item, old.median AS before, new.median AS after,
  round(100 * (after / before - 1)) AS percent
FROM monthly old JOIN monthly new USING (search_item)
WHERE old.month = '2026-10' AND new.month = '2026-11'
  AND least(old.listings, new.listings) >= 10
ORDER BY percent DESC LIMIT 20`,
  },
  {
    name: "Medians per month of one item",
    sql: `SELECT strftime(search_item_timestamp::DATE, '%Y-%m') AS month,
  median(p50) AS median, count(*) AS searches
FROM listing
WHERE search_item = 'Scroll for Gloves for ATT 60%' AND percent_complete > 0.6
GROUP BY month ORDER BY month DESC`,
  },
  {
    name: "Valuable items with an old price",
    sql: `SELECT search_item, p50 AS median, search_results,
  search_item_timestamp::DATE AS updated
FROM items WHERE p50 > 1000000 AND search_results >= 10
ORDER BY updated LIMIT 20`,
  },
  {
    name: "The dearest 60% scrolls, or the cheapest without DESC",
    sql: `SELECT search_item, p50 AS median, search_results,
  search_item_timestamp::DATE AS updated
FROM items
WHERE search_item ILIKE '%scroll%' AND ends_with(search_item, '60%')
  AND search_results >= 10
ORDER BY p50 DESC LIMIT 10`,
  },
];
