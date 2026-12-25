import Fuse from "fuse.js";
import { ABBREVIATIONS, IGNORED } from "./search-words.js";

interface Item {
  search_item: string;
  search_item_timestamp: string;
  n_owled?: number;
}

const time = (timestamp: string) => new Date(timestamp || 0).getTime();

/** The latest first, which also decides between equally good matches. */
export const sortLatest = <T extends Item>(items: T[]): T[] =>
  [...items].sort(
    (a, b) => time(b.search_item_timestamp) - time(a.search_item_timestamp),
  );

const split = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** No name is this long, and very long texts would keep the server busy. */
const MAX_LENGTH = 100;

/** "earrings" also means "Earring". */
const toSingular = (word: string) =>
  /[^s]s$/.test(word) && word.length > 3 ? word.slice(0, -1) : word;

/**
 * What people typed. Each part has the words themselves, and the ones that an
 * abbreviation stands for. An item needs all words of one of them.
 */
function readQuery(text: string): string[][][] {
  const parts = text.split(/\s+/).flatMap((part) => {
    // "m.att" is "matt"
    const short = split(part).join("");
    return Object.hasOwn(ABBREVIATIONS, short)
      ? [[split(part), ABBREVIATIONS[short].split(" ")]]
      : split(part).map((word) => [[word]]);
  });
  const useful = parts.filter(([[word]]) => !IGNORED.includes(word));
  return (useful.length ? useful : parts).map((ways) =>
    ways.map((words) => words.map(toSingular)),
  );
}

/** The query, and the same one with two neighbours as one word. */
function joinQuery(query: string[][][]): string[][][][] {
  const joined = query.slice(1).flatMap(([[second]], i) => {
    const [[first]] = query[i];
    return /\d/.test(first + second)
      ? []
      : [[...query.slice(0, i), [[first + second]], ...query.slice(i + 2)]];
  });
  return [query, ...joined];
}

/** "Pole Arm" is also written "Polearm". */
const joinNext = (words: string[]) =>
  words.slice(1).map((word, i) => words[i] + word);

/** 10 is not 100, but one digit can be the start of a number. */
const begins = (name: string, word: string) =>
  /^\d{2,}$/.test(word) ? name === word : name.startsWith(word);

const readNumbers = (words: string[]) =>
  words.flatMap((word) => word.match(/\d+/g) ?? []);

/**
 * Whether a name has all numbers that people typed. Similar names can have
 * other letters, but another number is another item.
 */
function fitsNumbers(names: string[], query: string[][][]): boolean {
  const numbers = readNumbers(names);
  return query
    .filter(([typed]) => readNumbers(typed).length)
    .every(([typed, meaning]) =>
      // "1h" is no number
      meaning
        ? [typed, meaning].some((way) =>
            way.every((word) => names.some((name) => begins(name, word))),
          )
        : readNumbers(typed).every((number) =>
            numbers.some((name) => begins(name, number)),
          ),
    );
}

/** How many letters are wrong, missing, extra or swapped with the next one. */
function countTypos(a: string, b: string): number {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

function isClose(name: string, word: string): boolean {
  if (begins(name, word)) return true;
  // short words and numbers are too easily something else
  if (word.length < 4 || /\d/.test(word)) return false;
  const allowed = word.length < 7 ? 1 : 2;
  if (name.length < word.length - allowed) return false;
  // people may not have typed the whole word yet
  return [name, name.slice(0, word.length)].some(
    (part) => countTypos(part, word) <= allowed,
  );
}

/** Remembers the answers, because many names have the same words. */
function remember(fits: typeof begins): typeof begins {
  const known = new Map<string, boolean>();
  return (name, word) => {
    const key = `${name} ${word}`;
    let answer = known.get(key);
    if (answer === undefined) known.set(key, (answer = fits(name, word)));
    return answer;
  };
}

/**
 * The search of Items, of Home and of the bar of a phone. It finds the items
 * with all words, in any order, and the ones with the most uploads are first.
 * If there are none, it finds similar names, and then names with other typos.
 * All of them have the numbers that people typed.
 *
 * @param getShortName the name that Home shows, which can be searched too
 */
export function createSearch<T extends Item>(
  items: T[],
  getShortName?: (item: T) => string,
) {
  const rows = items.map((item) => {
    const words = split(item.search_item ?? "");
    const shortName = getShortName?.(item) ?? "";
    return {
      item,
      shortName,
      words: [...words, ...joinNext(words), ...split(shortName)],
    };
  });
  let fuse: Fuse<(typeof rows)[number]> | undefined;

  const findSimilar = (text: string, query: string[][][]) => {
    fuse ??= getShortName
      ? new Fuse(rows, { keys: ["shortName"], threshold: 0.4 })
      : new Fuse(rows, { keys: ["item.search_item"], threshold: 0.3 });
    return fuse
      .search(text)
      .map((result) => result.item)
      .filter(({ words }) => fitsNumbers(words, query));
  };

  return (typedText: string, limit = Infinity): T[] => {
    const text = typedText.slice(0, MAX_LENGTH);
    const query = readQuery(text);
    const queries = joinQuery(query);
    const find = (fits: typeof begins) =>
      rows.filter(({ words }) =>
        queries.some((parts) =>
          parts.every((ways) =>
            ways.some((way) =>
              way.every((word) => words.some((name) => fits(name, word))),
            ),
          ),
        ),
      );
    // people who want Magic Att. say so
    const typed = query.flat(2);
    const isPlain = typed.includes("att") && !typed.includes("magic");
    const isLower = (words: string[]) =>
      Number(isPlain && words.includes("magic"));
    const sort = (found: typeof rows) =>
      found.sort(
        (a, b) =>
          isLower(a.words) - isLower(b.words) ||
          (b.item.n_owled ?? 0) - (a.item.n_owled ?? 0),
      );

    let found = query.length ? sort(find(begins)) : [];
    if (!found.length) found = findSimilar(text, query);
    if (!found.length && query.length) found = sort(find(remember(isClose)));
    return found.slice(0, limit).map(({ item }) => item);
  };
}
