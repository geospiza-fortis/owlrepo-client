// What people type, and the words of the item names that it means.
// A word at the left also finds the items with all words at the right.
export const ABBREVIATIONS: Record<string, string> = {
  // scrolls: the item and what it raises
  gfa: "gloves att",
  gfm: "gloves magic att",
  cfa: "claw att",
  bfa: "bow att",
  dfa: "dagger att",
  kfa: "knuckle att",
  wfm: "wand magic att",
  cfi: "cape int",
  cfd: "cape dex",
  cfl: "cape luk",
  cfs: "cape str",
  hfi: "helmet int",
  hfd: "helmet dex",
  efi: "earring int",
  efd: "earring dex",
  efl: "earring luk",
  ofi: "overall int",
  ofd: "overall dex",
  ofl: "overall luk",
  sfj: "shoes jump",

  // other items
  ws: "white scroll",
  cs: "chaos scroll",
  css: "clean slate scroll",
  mb: "mastery book",
  pac: "pink adventurer cape",
  bwg: "brown work gloves",

  // values. "att", "int", "dex", "luk", "str", "acc" and "avoid" are the
  // beginnings of words in the names, so they work without being here.
  matt: "magic att",
  matk: "magic att",
  atk: "att",
  attack: "att",
  strength: "str",
  dexterity: "dex",
  intelligence: "int",
  luck: "luk",
  defense: "def",

  // kinds of items
  helm: "helmet",
  xbow: "crossbow",
  "1h": "one handed",
  "2h": "two handed",
};

/** These say nothing about the item. */
export const IGNORED = ["for", "of", "the"];
