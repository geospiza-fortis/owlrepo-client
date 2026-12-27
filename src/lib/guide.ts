import { daysSinceUpdate } from "#lib/age.js";
import type { IndexedItem } from "#lib/prices.js";
import Fuse from "fuse.js";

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

/** The category as the card shows it. Only the full name of an axe has the hands. */
function getLabel(category: string, name: string): string {
  const item = category.split(" ").at(-1);
  if (name.toLowerCase().includes("one-handed")) return `1h ${item}`;
  if (name.toLowerCase().includes("two-handed")) return `2h ${item}`;
  return category;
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
      label: getLabel(category_data[row.search_item].category, row.search_item),
      days_since_update: daysSinceUpdate(row.search_item_timestamp),
    }));

  return price_data;
}

const toWords = (text: string) => text.toLowerCase().split(" ").filter(Boolean);

/**
 * Find items that have all words of a search, or the start of them. This looks
 * at the names on the cards first, then at the full names, and then for typos.
 */
function createSearch(rows: ReturnType<typeof transform>) {
  const items = rows.map((row) => {
    const short = `${row.label} ${row.stat} ${row.percent}%`;
    return { row, short, full: `${short} ${row.search_item}` };
  });
  const fuse = new Fuse(items, { keys: ["full"], threshold: 0.4 });
  return (query: string) => {
    const find = (key: "short" | "full") =>
      items.filter((item) => {
        const words = toWords(item[key]);
        return toWords(query).every((typed) =>
          words.some(
            (word) => word.startsWith(typed) || typed.startsWith(word),
          ),
        );
      });
    let found = find("short");
    if (!found.length) found = find("full");
    if (!found.length) found = fuse.search(query).map(({ item }) => item);
    return found.map(({ row }) => row);
  };
}

export { cardColor, CATEGORIES, createSearch, transform };
