import { Worker } from "node:worker_threads";
import { toSlug } from "$lib/slug.js";
import { getQuery } from "./queries.js";
import workerCode from "./listings.worker.js?raw";

// The export that was grouped last, and its listings: the JSON of all items, and
// the positions of each slug in it
let source = null;
let listings = null;
let pending = null;

function groupByItem(body) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerCode, {
      eval: true,
      workerData: body,
      // instances have 384 MB, so collect garbage early
      resourceLimits: { maxOldGenerationSizeMb: 128 },
    });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () => reject(new Error("could not group listings")));
  });
}

async function refresh(entry) {
  const slugs = new Map();
  const { block, positions } = await groupByItem(entry.body);
  const counts = [];
  for (const [name, start, end, count] of positions) {
    counts.push([name, count]);
    // names that only differ in case or punctuation share a page
    const slug = toSlug(name);
    slugs.set(slug, [...(slugs.get(slug) || []), [start, end]]);
  }
  listings = { block: Buffer.from(block.buffer), slugs, counts, source: entry };
  source = entry;
}

// While a new export is processed, this returns the listings of the previous one
async function load() {
  const entry = await getQuery("search_item_listing");
  if (entry.status !== 200) throw new Error(`GCS returned ${entry.status}`);

  if (entry !== source && !pending) {
    pending = refresh(entry).finally(() => (pending = null));
    // nobody waits for this if there are listings already
    pending.catch((err) => console.error("could not refresh listings", err));
  }
  if (!listings) await pending;
  return listings;
}

/**
 * Get the number of listings of each item, and the export that they are from.
 */
export async function getCounts() {
  const { counts, source } = await load();
  return { counts, source };
}

/**
 * Get the listings of an item, or an empty list if there is no such item.
 */
export async function getListings(slug) {
  const { block, slugs } = await load();
  return (slugs.get(slug) || []).flatMap(([start, end]) =>
    JSON.parse(block.toString("utf8", start, end)),
  );
}
