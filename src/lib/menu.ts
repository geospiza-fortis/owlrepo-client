export interface Link {
  text: string;
  href: string;
  target?: "_blank";
}

const items = { text: "Items", href: "/items" };
const explore = { text: "Explore", href: "/explore" };
const upload = { text: "Upload", href: "/upload" };
const uploads = { text: "Your uploads", href: "/personal" };
const about = { text: "About", href: "/about" };
export const screenshots = { text: "Screenshots", href: "/screenshots" };

/** The menu bar of a computer, on the left and on the right. */
export const start: Link[] = [items, explore, uploads];
export const end: Link[] = [about, upload];

/** The tabs of a phone, and everything else behind "More". */
export const tabs: (Link & { icon: "home" | "search" | "chart" })[] = [
  { text: "Home", href: "/", icon: "home" },
  { ...items, icon: "search" },
  { ...explore, icon: "chart" },
];
export const more: Link[] = [upload, uploads, about];

/** If a link belongs to the open page. The page of an item belongs to Items. */
export const isActive = (href: string, path: string): boolean =>
  path === href || (href !== "/" && path.startsWith(`${href}/`));

const GITHUB = "https://github.com/geospiza-fortis/owlrepo-client";
export const forum = {
  text: "Forum thread",
  href: "https://forum.legends.ml/index.php?threads/owlrepo-a-repository-of-transcribed-owl-searches.32316/",
};
/** The links to other sites. In the desktop app, those with a target do not open. */
export const outside: Link[] = [
  { text: "MapleLegends", href: "https://legends.ml/", target: "_blank" },
  forum,
  { text: "Desktop client for Windows", href: `${GITHUB}/releases` },
  { text: "Source code", href: GITHUB },
];
