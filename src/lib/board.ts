import { daysSinceUpdate } from "./age.js";
import type { CategorizedScroll } from "./guide.js";
import { isNumber } from "./missing.js";
import type { IndexedItem } from "./prices.js";

/** One item. It has no "latest" if nobody searched for it yet. */
export interface Cell {
  name: string;
  latest?: IndexedItem;
  isFresh: boolean;
  /** everything that the search looks at */
  text: string;
  /** the search is about this cell, and not about its whole row */
  isHit?: boolean;
}

/** One line of a board, with a cell for each of its columns. */
export interface Row {
  type: string;
  stat: string;
  cells: (Cell | undefined)[];
}

export interface Board {
  id: string;
  title: string;
  columns: string[];
  rows: Row[];
}

export const FRESH_DAYS = 28;

const RATES = ["10%", "30%", "60%", "70%", "100%"];
const BOOKS = ["20", "30"];
const ACCESSORIES = ["earring", "eye", "face", "pet"];

// The jobs that can use a mastery book. A new skill is shown in "Other books".
const JOBS = {
  Warrior:
    "Achilles, Advanced Combo Attack, Berserk, Blast, Brandish, Divine Charge, Enrage, Guardian, Heaven's Hammer, Holy Charge, Monster Magnet, Power Stance, Rush",
  Magician:
    "Angel Ray, Big Bang, Blizzard, Chain Lightning, Elquines, Fire Demon, Genesis, Holy Shield, Ice Demon, Ifrit, Infinity, Mana Reflection, Meteor Shower, Paralyze",
  Bowman:
    "Blind, Bow Expert, Concentrate, Frostprey, Hamstring Shot, Hurricane, Marksman Boost, Phoenix, Piercing Arrow, Sharp Eyes, Snipe",
  Thief:
    "Assassinate, Boomerang Step, Ninja Ambush, Ninja Storm, Shadow Claw, Shadow Shifter, Shadow Stars, Smokescreen, Taunt, Triple Throw, Venomous Star/Venomous Stab",
  Pirate:
    "Aerial Strike, Barrage, Battleship Cannon, Battleship Torpedo, Bullseye, Demolition, Dragon Strike, Elemental Boost, Energy Orb, Hypnotize, Rapid Fire, Snatch, Speed Infusion, Super Transformation, Time Leap, Wrath of the Octopi",
  "All jobs": "Maple Warrior",
};
const JOB_OF = Object.fromEntries(
  Object.entries(JOBS).flatMap(([job, skills]) =>
    skills.split(", ").map((skill) => [skill, job]),
  ),
);

/** All boards in their order, before they have rows. */
const LAYOUT: [title: string, columns: string[]][] = [
  ["Armor", RATES],
  ["Weapons", RATES],
  ["Accessories", RATES],
  ["Coins", ["Price"]],
  ["Et cetera", ["Price"]],
  ["Ores", ["Price"]],
  ...[...Object.keys(JOBS), "Other books"].map((job): [string, string[]] => [
    job,
    BOOKS,
  ]),
];

type Place = [board: string, type: string, stat: string, column: string];

function placeScroll(scroll: CategorizedScroll): Place {
  const { category, percent, stat, is_weapon } = scroll;
  // the data has one category for both kinds of axes and blunt weapons
  const hands = /^(axe|bw)$/.test(category)
    ? `${/two-handed/i.test(scroll.name) ? "2h" : "1h"} `
    : "";
  const type = (hands + category)
    .replace("one-handed", "1h")
    .replace("two-handed", "2h");
  const board = is_weapon
    ? "Weapons"
    : ACCESSORIES.includes(category)
      ? "Accessories"
      : "Armor";
  return [board, type[0].toUpperCase() + type.slice(1), stat, `${percent}%`];
}

function placeItem(name: string): Place {
  const [, level, skill] = /^\[Mastery Book (\d+)\] (.+)$/.exec(name) ?? [];
  if (skill) return [JOB_OF[skill] ?? "Other books", skill, "", level];
  const board = /\bCoins?\b/.test(name)
    ? "Coins"
    : name.endsWith(" Ore")
      ? "Ores"
      : "Et cetera";
  return [board, name, "", "Price"];
}

/** Lower case, and without the marks that people leave out. */
const simplify = (text: string) => text.toLowerCase().replaceAll("'", "");

/** Put the items of /api/v2/pages/home in the rows and columns of the boards. */
export function createBoards(
  index: IndexedItem[],
  scrolls: CategorizedScroll[],
): Board[] {
  const latest = new Map(
    index
      .filter((row) => isNumber(row.p50))
      .map((row) => [row.search_item, row]),
  );
  const places = new Map([
    ...index.map(
      (row) => [row.search_item, placeItem(row.search_item)] as const,
    ),
    ...scrolls.map((scroll) => [scroll.name, placeScroll(scroll)] as const),
  ]);

  const boards = LAYOUT.map(([title, columns]) => ({
    id: simplify(title).replaceAll(" ", "-"),
    title,
    columns,
    rows: new Map<string, Row>(),
  }));
  for (const [name, [title, type, stat, column]] of places) {
    const board = boards.find((board) => board.title === title)!;
    const at = board.columns.indexOf(column);
    if (at < 0) continue;
    const key = `${type} ${stat}`;
    const row = board.rows.get(key) ?? {
      type,
      stat,
      cells: board.columns.map(() => undefined),
    };
    board.rows.set(key, row);
    const item = latest.get(name);
    row.cells[at] = {
      name,
      latest: item,
      isFresh:
        !!item && daysSinceUpdate(item.search_item_timestamp) <= FRESH_DAYS,
      text: simplify(`${title} ${type} ${stat} ${column} ${name}`),
    };
  }
  return boards.map((board) => ({
    ...board,
    rows: [...board.rows]
      .sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }))
      .map(([, row]) => row),
  }));
}

/** The rows with a cell that has all words, which can be the start of a word. */
export function searchBoards(boards: Board[], text: string): Board[] {
  const words = simplify(text).split(/\s+/).filter(Boolean);
  // "10" is not the start of "100"
  const patterns = words.map(
    (word) =>
      new RegExp(
        `(^|[\\s[(/-])${word.replace(/[^\w\s]/g, "\\$&")}${/\d$/.test(word) ? "(?!\\d)" : ""}`,
      ),
  );
  const isHit = (cell?: Cell) =>
    !!cell && patterns.every((pattern) => pattern.test(cell.text));

  return boards.map((board) => ({
    ...board,
    rows: board.rows
      .filter((row) => row.cells.some(isHit))
      .map((row) => {
        const isWhole = row.cells.every((cell) => !cell || isHit(cell));
        const mark = (cell?: Cell) =>
          cell && { ...cell, isHit: !isWhole && isHit(cell) };
        return { ...row, cells: row.cells.map(mark) };
      }),
  }));
}
