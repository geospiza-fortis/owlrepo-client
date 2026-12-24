import Fuse from "fuse.js";

interface Item {
  search_item: string;
  search_item_timestamp: string;
}

const time = (timestamp: string) => new Date(timestamp || 0).getTime();

/** The latest first, which also decides between equally good matches. */
export const sortLatest = <T extends Item>(items: T[]): T[] =>
  [...items].sort(
    (a, b) => time(b.search_item_timestamp) - time(a.search_item_timestamp),
  );

/** The search of the page Items, with the best matches first. */
export function createSearch<T extends Item>(items: T[]) {
  const fuse = new Fuse(items, { keys: ["search_item"], threshold: 0.3 });
  return (text: string, limit = -1): T[] =>
    fuse.search(text, { limit }).map((result) => result.item);
}
