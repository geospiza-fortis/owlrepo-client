export interface Link {
  text: string;
  href: string;
}

const summary = { text: "Summary", href: "/summary" };
const items = { text: "Items", href: "/items" };
const upload = { text: "Upload", href: "/upload" };
const about = { text: "About", href: "/about" };
export const screenshots = { text: "Screenshots", href: "/screenshots" };
export const mapleLegends = {
  text: "MapleLegends",
  href: "https://legends.ml/",
};

/** The menu bar of a computer, and the menu "Other" in it. */
export const bar: Link[] = [summary, items, upload, about];
export const other: Link[] = [
  { text: "Charts", href: "/charts" },
  { text: "Explore", href: "/explore" },
  { text: "Recommendations", href: "/recommendation" },
  { text: "Personal", href: "/personal" },
  { text: "Sign and Verify", href: "/sign" },
  {
    text: "Forum",
    href: "https://forum.legends.ml/index.php?threads/owlrepo-a-repository-of-transcribed-owl-searches.32316/",
  },
  {
    text: "Desktop Client (Github)",
    href: "https://github.com/geospiza-fortis/owlrepo-client/releases",
  },
];

/** The tabs of a phone, and everything else behind "More". */
export const tabs: (Link & { icon: "home" | "search" | "table" })[] = [
  { text: "Home", href: "/", icon: "home" },
  { ...items, icon: "search" },
  { ...summary, icon: "table" },
];
export const more: Link[] = [upload, ...other, about, mapleLegends];

/** If a link belongs to the open page. The page of an item belongs to Items. */
export const isActive = (href: string, path: string): boolean =>
  path === href || (href !== "/" && path.startsWith(`${href}/`));

/** Other sites open in a new tab. */
export const target = (href: string): string | undefined =>
  href.startsWith("https://") ? "_blank" : undefined;
