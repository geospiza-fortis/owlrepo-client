// Group the listings by item. This takes seconds on a small instance, so it
// runs in a worker to keep the server responsive.
const { parentPort, workerData } = require("node:worker_threads");
const { gunzipSync } = require("node:zlib");

// This stays JavaScript: it is started from its text, which is not compiled

/** @type {{ search_item: string | null }[]} */
const listings = JSON.parse(gunzipSync(workerData).toString());

/** @type {Map<string | null, typeof listings>} */
const groups = new Map();
for (const row of listings) {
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
parentPort?.postMessage({ block, positions }, [block.buffer]);
