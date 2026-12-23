import { Worker } from "node:worker_threads";
import { toSlug } from "#lib/slug.js";
import type { PriceSummary } from "#lib/prices.js";
import { getQuery, isExport, type Export } from "./queries.js";
import workerCode from "./listings.worker.js?raw";

// The export that was grouped last, and its listings: the JSON of all items, and
// the positions of each slug in it
let source: Export | null = null;
let listings: Listings | null = null;
let pending: Promise<void> | null = null;

/** The start and end of the JSON of an item in the block. */
type Position = [start: number, end: number];

interface Listings {
  block: Buffer;
  slugs: Map<string, Position[]>;
  /** the number of listings of each item */
  counts: [name: string, count: number][];
  /** the export that this was made from */
  source: Export;
}

/** What listings.worker.js sends back. */
export interface Grouped {
  block: Uint8Array<ArrayBuffer>;
  positions: [name: string | null, start: number, end: number, count: number][];
}

function groupByItem(body: Buffer): Promise<Grouped> {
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

async function refresh(entry: Export): Promise<void> {
  const slugs: Listings["slugs"] = new Map();
  const { block, positions } = await groupByItem(entry.body);
  const counts: Listings["counts"] = [];
  for (const [name, start, end, count] of positions) {
    // the name could not be read, so there is no page to show it on
    if (!name) continue;
    counts.push([name, count]);
    // names that only differ in case or punctuation share a page
    const slug = toSlug(name);
    slugs.set(slug, [...(slugs.get(slug) || []), [start, end]]);
  }
  listings = { block: Buffer.from(block.buffer), slugs, counts, source: entry };
  source = entry;
}

// While a new export is processed, this returns the listings of the previous one
async function load(): Promise<Listings> {
  const entry = await getQuery("search_item_listing");
  if (!isExport(entry)) throw new Error(`GCS returned ${entry.status}`);

  if (entry !== source && !pending) {
    pending = refresh(entry).finally(() => (pending = null));
    // nobody waits for this if there are listings already
    pending.catch((err) => console.error("could not refresh listings", err));
  }
  if (!listings) await pending;
  if (!listings) throw new Error("there are no listings");
  return listings;
}

/**
 * Get the number of listings of each item, and the export that they are from.
 */
export async function getCounts(): Promise<
  Pick<Listings, "counts" | "source">
> {
  const { counts, source } = await load();
  return { counts, source };
}

/**
 * Get the listings of an item, or an empty list if there is no such item.
 */
export async function getListings(slug: string): Promise<PriceSummary[]> {
  const { block, slugs } = await load();
  return (slugs.get(slug) || []).flatMap(([start, end]) =>
    JSON.parse(block.toString("utf8", start, end)),
  );
}
