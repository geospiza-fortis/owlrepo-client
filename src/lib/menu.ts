export interface Link {
  text: string;
  href: string;
}

const items = { text: "Items", href: "/items" };
const explore = { text: "Explore", href: "/explore" };
const upload = { text: "Upload", href: "/upload" };
const uploads = { text: "Your uploads", href: "/personal" };
const about = { text: "About", href: "/about" };
const game = { text: "MapleLegends", href: "https://legends.ml/" };
export const screenshots = { text: "Screenshots", href: "/screenshots" };

/** The menu bar of a computer, on the left and on the right. */
export const start: Link[] = [items, explore, uploads];
export const end: Link[] = [about, game, upload];

/** The tabs of a phone, and everything else behind "More". */
export const tabs: (Link & { icon: "home" | "search" | "chart" })[] = [
  { text: "Home", href: "/", icon: "home" },
  { ...items, icon: "search" },
  { ...explore, icon: "chart" },
];
export const more: Link[] = [upload, uploads, about, game];

/** If a link belongs to the open page. The page of an item belongs to Items. */
export const isActive = (href: string, path: string): boolean =>
  path === href || (href !== "/" && path.startsWith(`${href}/`));

/** Other sites open in a new tab. */
export const target = (href: string): string | undefined =>
  href.startsWith("https://") ? "_blank" : undefined;
