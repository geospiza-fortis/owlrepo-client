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

const tokens = (text: string): string[] =>
  text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** Require all words when possible, keeping Fuse's ranking and typo fallback. */
export function createSearch<T extends Item>(items: T[]) {
  const fuse = new Fuse(items, { keys: ["search_item"], threshold: 0.3 });
  const names = items.map((item) => tokens(item.search_item));
  return (text: string, limit = -1): T[] => {
    const query = tokens(text);
    if (!query.length) return [];
    const matches = items.filter((_, i) =>
      query.every((term) =>
        names[i].some((word) =>
          /^\d+$/.test(term) ? word === term : word.startsWith(term),
        ),
      ),
    );
    const ranked = fuse.search(text).map((result) => result.item);
    if (!matches.length) return limit < 0 ? ranked : ranked.slice(0, limit);
    const remaining = new Set(matches);
    const found = ranked
      .filter((item) => remaining.delete(item))
      .concat([...remaining]);
    return limit < 0 ? found : found.slice(0, limit);
  };
}

const toWords = (text: string) => text.toLowerCase().split(" ").filter(Boolean);

/** Whether a name has all words that people typed, or the start of them. */
export function hasWords(name: string, typedText: string): boolean {
  const words = toWords(name);
  return toWords(typedText).every((typed) =>
    words.some((word) => word.startsWith(typed) || typed.startsWith(word)),
  );
}
