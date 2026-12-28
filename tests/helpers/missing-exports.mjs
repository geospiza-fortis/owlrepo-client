// Preload this into the built site (node --import) to replace the exports in
// storage with a few items that have missing values. With FAIL=1, there are none.
import { EventEmitter } from "node:events";
import https from "node:https";
import { Readable } from "node:stream";

const prices = { p0: 1e6, p25: 2e6, p50: 3e6, p75: 4e6, p100: 5e6 };
const complete = {
  task_id: "complete",
  client_thumbprint: null,
  search_item_timestamp: "2026-12-01T00:00:00",
  search_item: "Heartstopper",
  search_results: 20,
  sum_bundle: 30,
  num_outlier: 0,
  percent_complete: 0.9,
  ...prices,
  mean: 3e6,
  std: 1e6,
  n_owled: 5,
};
const withoutPrices = {
  ...complete,
  sum_bundle: null,
  ...Object.fromEntries(Object.keys(prices).map((key) => [key, null])),
  mean: null,
  std: null,
};
const withoutDate = { ...complete, search_item_timestamp: null };
// at the limits of "Worth uploading", which counts from the newest search
const old = { ...complete, search_item_timestamp: "2026-10-01T00:00:00" };
const limits = [
  { ...old, search_item: "Sword" },
  { ...old, search_item: "Scroll with 8 results", search_results: 8 },
  { ...old, search_item: "Scroll with 9 results", search_results: 9 },
  { ...old, search_item: "Scroll with a low price", p25: 350000 },
  ...[
    ["27", "2026-11-05T00:00:00"],
    ["28", "2026-11-04T23:59:59"],
    ["365", "2025-12-02T00:00:00"],
    ["366", "2025-12-01T23:59:59"],
  ].map(([days, search_item_timestamp]) => ({
    ...complete,
    search_item: `Scroll after ${days} days`,
    search_item_timestamp,
  })),
];
const EXPORTS = {
  search_item_index: [
    complete,
    { ...withoutPrices, search_item: "Onyx Apple", n_owled: 4 },
    {
      ...complete,
      search_item: null,
      search_item_timestamp: "2026-12-02T12:00:00",
    },
    ...limits,
    { ...complete, search_item: "Sunburst", p50: 9e6, n_owled: 1 },
    { ...withoutDate, search_item: "Scroll without a date", n_owled: 1 },
    { ...withoutDate, search_item: "Another scroll", n_owled: 1 },
    {
      ...complete,
      search_item: "Scroll without results",
      search_results: null,
      n_owled: 1,
    },
  ],
  search_item_listing: [
    complete,
    {
      ...withoutPrices,
      search_item_timestamp: "2026-12-02T00:00:00",
      search_results: 25,
    },
    {
      ...complete,
      search_item_timestamp: "2026-12-03T00:00:00",
      search_results: 30,
    },
    { ...withoutPrices, search_item: "Onyx Apple" },
    withoutDate,
    { ...withoutDate, search_item: "Scroll without a date" },
    // a rough estimate, with one shop that asks far more than the others
    {
      ...complete,
      search_item: "Maple Shield",
      search_results: 6,
      num_outlier: 1,
      p0: 450000,
      p25: 500000,
      p50: 556000,
      p75: 600000,
      p100: 90e6,
      mean: 15e6,
      std: 30e6,
    },
    { ...complete, search_item: null },
  ],
  mllib_scrolls_category: [],
  scrolls_predict: [],
  heatmap: [],
};

const get = https.get;
https.get = (url, options, callback) => {
  const name = String(url).match(/\/v1\/queries\/(\w+)\.json$/)?.[1];
  if (!name) return get(url, options, callback);
  const request = new EventEmitter();
  request.destroy = () => {};
  const response = Readable.from([
    Buffer.from(JSON.stringify(EXPORTS[name] ?? [])),
  ]);
  response.statusCode = process.env.FAIL ? 503 : name in EXPORTS ? 200 : 404;
  response.headers = {
    expires: new Date(Date.now() + 3600_000).toUTCString(),
    "last-modified": new Date().toUTCString(),
  };
  setImmediate(() => callback(response));
  return request;
};
