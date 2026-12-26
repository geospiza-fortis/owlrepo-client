export interface Link {
  text: string;
  href: string;
}

const items = { text: "Items", href: "/items" };
const explore = { text: "Explore", href: "/explore" };
const others: Link[] = [
  { text: "Upload", href: "/upload" },
  { text: "Your uploads", href: "/personal" },
  { text: "About", href: "/about" },
  { text: "MapleLegends", href: "https://legends.ml/" },
];
export const screenshots = { text: "Screenshots", href: "/screenshots" };

/** The menu bar of a computer. */
export const bar: Link[] = [items, explore, ...others];

/** The tabs of a phone, and everything else behind "More". */
export const tabs: (Link & { icon: "home" | "search" | "chart" })[] = [
  { text: "Home", href: "/", icon: "home" },
  { ...items, icon: "search" },
  { ...explore, icon: "chart" },
];
export const more = others;

/** If a link belongs to the open page. The page of an item belongs to Items. */
export const isActive = (href: string, path: string): boolean =>
  path === href || (href !== "/" && path.startsWith(`${href}/`));

/** Other sites open in a new tab. */
export const target = (href: string): string | undefined =>
  href.startsWith("https://") ? "_blank" : undefined;
