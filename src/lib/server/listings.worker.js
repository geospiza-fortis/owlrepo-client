// Group the listings by item. This takes seconds on a small instance, so it
// runs in a worker to keep the server responsive.
const { parentPort, workerData } = require("node:worker_threads");
const { gunzipSync } = require("node:zlib");

const groups = new Map();
for (const row of JSON.parse(gunzipSync(workerData).toString())) {
  const rows = groups.get(row.search_item);
  if (rows) rows.push(row);
  else groups.set(row.search_item, [row]);
}

// One block of JSON and the position of each item in it. Moving a block to the
// main thread does not copy it, unlike objects or strings.
const chunks = [];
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
parentPort.postMessage({ block, positions }, [block.buffer]);
