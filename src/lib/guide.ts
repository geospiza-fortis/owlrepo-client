import { daysSinceUpdate } from "#lib/age.js";
import type { IndexedItem } from "#lib/prices.js";
import Fuse from "fuse.js";
import { escapeRegExp } from "lodash-es";

/** Where an item is shown on Home. */
interface Place {
  /** the card, see CATEGORIES */
  percent: string;
  /** items of one category are next to each other */
  category: string;
  stat: string;
}

/** A scroll of the export mllib_scrolls_category. */
export interface CategorizedScroll extends Place {
  name: string;
}

const CATEGORIES = [
  "10",
  "30",
  "60",
  "70",
  "100",
  "coins",
  "etc",
  "ores",
  "mastery",
];
const ETC_DATA = Object.fromEntries(
  Object.entries({
    "Clean Slate Scroll 20%": {
      category: "clean slate",
      stat: "20%",
    },
    "Clean Slate Scroll 1%": {
      category: "clean slate",
      stat: "1%",
    },
    "Chaos Scroll 60%": {
      category: "chaos scroll",
    },
    "White Scroll": {
      category: "white scroll",
    },
    "Onyx Apple": {
      category: "onyx apple",
    },
    "Zombie's Lost Gold Tooth": {
      category: "gold tooth",
    },
    "Dragon Scale": {
      category: "dragon scale",
    },
    "Piece of Time": {
      category: "piece of time",
    },
    "Eye of Fire": {
      category: "eye of fire",
    },
    Sunburst: {
      category: "sunburst",
    },
    "Spirit of Fantasy Theme Park": {
      category: "spirit of fantasy theme park",
    },
    Heartstopper: {
      category: "heartstopper",
    },
  }).map(([key, value]) => [
    key,
    {
      percent: "etc",
      stat: "",
      ...value,
    },
  ]),
);

const ORES = Object.fromEntries(
  [
    "Power Crystal Ore",
    "DEX Crystal Ore",
    "LUK Crystal Ore",
    "Black Crystal Ore",
    "Dark Crystal Ore",
    "Mithril Ore",
    "Steel Ore",
  ].map((row) => [
    row,
    {
      percent: "ores",
      category: row.toLowerCase().replace("ore", "").trim(),
      stat: "",
    },
  ]),
);

/** The color of a card, see --owl-card-1 to --owl-card-7. */
function cardColor(percent: string): string {
  return `var(--owl-card-${(CATEGORIES.indexOf(percent) % 7) + 1})`;
}

function transform(index: IndexedItem[], category: CategorizedScroll[]) {
  let category_data: Record<string, Place> = {
    // normal scrolls
    ...Object.fromEntries(category.map((row) => [row.name, row])),
    // mastery books
    ...Object.fromEntries(
      index
        .filter((row) => row.search_item.includes("Mastery Book"))
        .map((row) => [
          row.search_item,
          {
            percent: "mastery",
            category: row.search_item.split("]")[1].trim().toLowerCase(),
            stat: row.search_item.includes("20") ? "20" : "30",
          },
        ]),
    ),
    // other stuff
    ...ETC_DATA,
    ...ORES,
    ...Object.fromEntries(
      index
        .filter(
          (row) =>
            row.search_item.includes("Prestigious Coin") ||
            row.search_item.includes("Mysterious Coin Pouch"),
        )
        .map((row) => [
          row.search_item,
          {
            percent: "coins",
            category: row.search_item
              .replace(/(\d+)$/g, "")
              .trim()
              .toLowerCase(),
            stat: (row.search_item.match(/(\d+)$/g) || [""])[0],
          },
        ]),
    ),
  };

  let price_data = index
    .filter((row) => row.search_item in category_data)
    .map((row) => ({
      ...category_data[row.search_item],
      ...row,
      days_since_update: daysSinceUpdate(row.search_item_timestamp),
    }));

  return price_data;
}

/** The short and the long names in the same words, without plurals. */
const simplify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[[\]]/g, "")
    .replace(/(one|two)[- ]handed/g, (_, n) => (n === "one" ? "1h" : "2h"))
    .replace(/magic att/g, "m.att")
    .replace(/s\b/g, "")
    .trim();

/** Find items where each word of the search starts one of their words. */
function createSearch<T extends Place & { search_item: string }>(rows: T[]) {
  const items = rows.map((row) => ({
    row,
    text: simplify(
      `${row.category} ${row.stat} ${row.percent} ${row.search_item}`,
    ),
  }));
  const words = [...new Set(items.flatMap(({ text }) => text.split(/\s+/)))];
  const fuse = new Fuse(words, { threshold: 0.4 });
  const sort = (word: string) => word.split("").sort().join("");
  // typos: the word with the same letters, or the most similar one
  const correct = (typed: string) =>
    words.find((word) => sort(word) === sort(typed)) ??
    fuse.search(typed)[0]?.item;
  const find = (word: string, from = items) => {
    // 10 is not 100
    const end = /\d$/.test(word) ? "(?!\\d)" : "";
    const pattern = new RegExp(`(^|\\s)${escapeRegExp(word)}${end}`);
    return from.filter(({ text }) => pattern.test(text));
  };
  return (query: string): T[] => {
    let found = items;
    for (const typed of simplify(query).split(/\s+/)) {
      const word = find(typed).length ? typed : correct(typed);
      found = word ? find(word, found) : [];
    }
    return found.map(({ row }) => row);
  };
}

export { cardColor, CATEGORIES, createSearch, transform };
