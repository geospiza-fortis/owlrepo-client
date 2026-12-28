// Group the listings by item. This takes seconds on a small instance, so it
// runs in a worker to keep the server responsive.
const { parentPort, workerData } = require("node:worker_threads");
const { gunzipSync } = require("node:zlib");

// This stays JavaScript: it is started from its text, which is not compiled

/** @type {{ search_item: string | null, search_item_timestamp: string | null }[]} */
const listings = JSON.parse(gunzipSync(workerData).toString());

/** @type {Map<string | null, typeof listings>} */
const groups = new Map();
/** @type {Record<string, [month: string, uploads: number, items: Set<string>]>} */
const months = {};
for (const row of listings) {
  // the times are in UTC
  if (row.search_item_timestamp) {
    const day = `${row.search_item_timestamp.slice(0, 7)}-01`;
    const month = (months[day] ??= [day, 0, new Set()]);
    month[1]++;
    if (row.search_item) month[2].add(row.search_item);
  }
  const rows = groups.get(row.search_item);
  if (rows) rows.push(row);
  else groups.set(row.search_item, [row]);
}

// One block of JSON and the position of each item in it. Moving a block to the
// main thread does not copy it, unlike objects or strings.
/** @type {Buffer[]} */
const chunks = [];
/** @type {import("./listings.js").Grouped["positions"]} */
const positions = [];
let start = 0;
for (const [name, rows] of groups) {
  const chunk = Buffer.from(JSON.stringify(rows));
  chunks.push(chunk);
  positions.push([name, start, start + chunk.length, rows.length]);
  start += chunk.length;
}
const block = new Uint8Array(start);
positions.forEach(([, offset], i) => block.set(chunks[i], offset));
/** @type {import("./listings.js").Grouped["uploads"]} */
const uploads = Object.values(months)
  .sort(([a], [b]) => (a < b ? -1 : 1))
  .map(([month, count, items]) => [month, count, items.size]);
parentPort?.postMessage({ block, positions, uploads }, [block.buffer]);
