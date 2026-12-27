// Everything that the site tells Google Analytics goes through here. Only the
// live site sends it. Elsewhere the events stay in "dataLayer", where the tests
// read them.
//
// Never pass on: keys or thumbprints of uploaders, names of players or files,
// SQL, or messages of errors.
import { browser } from "$app/env";
import { page } from "$app/state";
import { report } from "./report.js";
import { toSlug } from "./slug.js";

const ID = "G-NBGZYVSFSH";
const HOSTS = ["owlrepo.com", "www.owlrepo.com"];

const DEPTHS = [25, 50, 75, 90] as const;
const ROWS = [10, 20, 40, 100, 200] as const;

export type FileReason =
  | "name"
  | "damaged"
  | "size"
  | "no_search"
  | "not_png"
  | "same_name"
  | "other";

export type UploadFailure =
  | "token"
  | "network"
  | "refused"
  | "too_many"
  | "server"
  | "other";

/** The events and their fields. Google adds the device, the time and more. */
interface Events {
  /** Google also sends this name by itself, but without "page_route". */
  page_view: Record<never, never>;
  /** "click" is an event of Google, for links to other sites. */
  ui_click: {
    /** The part of the page, like "tabs" or "menu" */
    area: string;
    /** The name of the button, or the page that a link opens */
    target: string;
    item?: string;
    /** The search that this item was found with */
    search_term?: string;
  };
  /** "scroll" is an event of Google, only for 90%. */
  read_depth: { percent: (typeof DEPTHS)[number] };
  rows_seen: { rows: (typeof ROWS)[number] };
  search: { search_term: string; results: number };
  setting: { setting: string; value: string };
  upload_files: { files: number; refused: number };
  upload_refused: {
    reason: FileReason;
    files: number;
    by: "browser" | "server";
  };
  upload_start: { files: number };
  upload_finish: { files: number };
  upload_fail: {
    reason: UploadFailure;
    files: number;
  };
  /** Without anything that people wrote. "ui_click" tells where it was opened. */
  feedback_sent: Record<never, never>;
  load_error: { what: string };
  run_query: { kind: "own" | "template" | "shared"; result: "ok" | "error" };
}

/** Why a file was refused. Analytics only gets the reason. */
export interface Refusal {
  reason: FileReason;
  name_kind?: "mac" | "game" | "other";
  width?: number;
  height?: number;
}

/** The reason why a screenshot cannot be used, with a message for people. */
export class FileError extends Error {
  refusal: Refusal;

  constructor(
    reason: FileReason,
    message: string,
    detail?: Omit<Refusal, "reason">,
  ) {
    super(message);
    this.refusal = { reason, ...detail };
  }
}

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

// Google only reads "arguments", no arrays
function gtag(..._args: unknown[]) {
  // eslint-disable-next-line prefer-rest-params
  (window.dataLayer ??= []).push(arguments);
}

/** An address without a search or a query of Explore. */
function cleanAddress(address: string): string {
  if (!address) return "";
  const url = new URL(address);
  url.hash = "";
  url.searchParams.delete("q");
  url.searchParams.delete("keyword");
  return url.href;
}

let address: string | undefined;
let referrer = "";
/** Without this, Google takes the address from the browser, with the search. */
const getPlace = () => ({
  page_location: cleanAddress(location.href),
  page_title: document.title,
  page_referrer: referrer,
});

/** Send an event. This never fails, and Google sends it later. */
export function track<Name extends keyof Events>(
  name: Name,
  fields: Events[Name],
): void {
  if (!browser) return;
  try {
    // the pattern of the address, like "/items/[slug]"
    gtag("event", name, {
      page_route: page.route.id ?? "none",
      ...fields,
      ...getPlace(),
    });
  } catch (err) {
    console.error(err);
  }
}

/** Count why files were refused, without their names. */
export function trackRefused(
  refusals: Refusal[],
  by: "browser" | "server",
): void {
  report(by, refusals);
  const reasons = refusals.map(({ reason }) => reason);
  for (const reason of new Set(reasons)) {
    const files = reasons.filter((other) => other === reason).length;
    track("upload_refused", { reason, files, by });
  }
}

/* Searches */

let search: { term: string; results: number } | undefined;
let lastSent = "";
let searchTimer: ReturnType<typeof setTimeout> | undefined;

/** People can paste anything into a search, also a key or an address. */
function clean(term: string): string {
  return term
    .trim()
    .replace(/\S*@\S*|\S{30,}/g, "(removed)")
    .slice(0, 100);
}

/**
 * Tell which search has its results on the screen. It counts once people stop
 * typing, open an item or leave the page. An empty text ends it.
 */
export function noteSearch(text: string, results: number): void {
  if (!browser) return;
  const term = clean(text);
  if (term !== search?.term) waitForTyping();
  search = term ? { term, results } : undefined;
}

function waitForTyping() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(sendSearch, 1500);
}

function sendSearch() {
  clearTimeout(searchTimer);
  // the way back from an item shows the same search again
  if (!search || search.term === lastSent) return;
  lastSent = search.term;
  track("search", { search_term: search.term, results: search.results });
}

/* Clicks */

/** An item was chosen from a list. */
export function trackItem(area: string, name: string): void {
  sendSearch();
  track("ui_click", {
    area,
    target: "item",
    item: toSlug(name),
    ...(search && { search_term: search.term }),
  });
}

/** The page that a link opens. Only the pages of items have a name. */
function describeLink(link: HTMLAnchorElement): string | undefined {
  if (!/^https?:$/.test(link.protocol)) return;
  if (link.origin !== location.origin) return link.hostname;
  return link.pathname.split("/")[1] || "home";
}

// One listener for all pages. "data-click" names a button or a group of links,
// and "data-area" a part of the page.
function onclick({ target }: Event) {
  if (!(target instanceof Element)) return;
  const control = target.closest<HTMLElement>(
    "a, button, summary, [data-item]",
  );
  if (!control) return;
  const area =
    control.closest<HTMLElement>("[data-area]")?.dataset.area ?? "page";
  const name = control.closest<HTMLElement>("[data-click]")?.dataset.click;
  if (name) {
    track("ui_click", { area, target: name });
  } else if (control.dataset.item) {
    // a row of Home opens its item too
    trackItem(area, control.dataset.item);
  } else if (control instanceof HTMLAnchorElement && control.href) {
    const slug = /^\/items\/([^/]+)/.exec(control.pathname)?.[1];
    if (slug && control.origin === location.origin) {
      trackItem(area, slug.replaceAll("_", " "));
      return;
    }
    const opens = describeLink(control);
    if (opens) track("ui_click", { area, target: opens });
  }
}

function onchange({ target }: Event) {
  if (!(target instanceof HTMLElement) || !target.dataset.setting) return;
  const { type, value, checked } = target as HTMLInputElement;
  track("setting", {
    setting: target.dataset.setting,
    value: type === "checkbox" ? String(checked) : value,
  });
}

function oninput({ target }: Event) {
  if (target instanceof HTMLInputElement && target.type === "search")
    waitForTyping();
}

/* Reading */

let sent = new Set<string>();
// People scroll with one of these. The page also moves by itself, for example to
// the old place after going back, and that says nothing.
const INPUTS = ["wheel", "touchmove", "pointerdown", "keydown"];
let isUsed = false;
let start = 0;
/** The lowest place that was on the screen, in pixels */
let bottom = 0;
let lastHeight = 0;
let scrollTimer: ReturnType<typeof setTimeout> | undefined;

function once(key: string, send: () => void) {
  if (sent.has(key)) return;
  sent.add(key);
  send();
}

function onscroll() {
  if (!isUsed || scrollY < start) start = scrollY;
  // a phone moves a little when its bars hide
  if (scrollY < start + 50) return;
  lastHeight ||= document.documentElement.scrollHeight;
  bottom = Math.max(bottom, scrollY + innerHeight);
  scrollTimer ??= setTimeout(measure, 500);
}

/** Send how far people came, once the page has its data and its height. */
function measure() {
  scrollTimer = undefined;
  const height = document.documentElement.scrollHeight;
  if (document.querySelector("[data-loading]") || height !== lastHeight) {
    lastHeight = height;
    scrollTimer = setTimeout(measure, 500);
    return;
  }
  // almost everything is on the screen without scrolling
  if (height < innerHeight * 1.1) return;
  for (const percent of DEPTHS) {
    if (bottom >= (height * percent) / 100)
      once(`depth ${percent}`, () => track("read_depth", { percent }));
  }
  const list = document.querySelector<HTMLElement>("[data-first-row]");
  if (!list) return;
  const seen = [...list.children].filter(
    (row) => row.getBoundingClientRect().top + scrollY < bottom,
  ).length;
  const last = Number(list.dataset.firstRow) + seen - 1;
  for (const rows of ROWS) {
    if (seen && last >= rows)
      once(`rows ${rows}`, () => track("rows_seen", { rows }));
  }
}

/* Pages */

/** Count a page. Another search, order or page number is the same page. */
export function openPage(): void {
  clearTimeout(scrollTimer);
  scrollTimer = undefined;
  sent = new Set();
  start = scrollY;
  isUsed = false;
  bottom = lastHeight = 0;
  try {
    referrer = address ?? cleanAddress(document.referrer);
    address = cleanAddress(location.href);
    // for the events that Google sends by itself
    gtag("set", getPlace());
    track("page_view", {});
  } catch (err) {
    console.error(err);
  }
}

/** The page is about to change. Its search does not count for the next one. */
export function closePage(): void {
  sendWaiting();
  search = undefined;
}

/** Send what still waits, before people leave. */
function sendWaiting() {
  sendSearch();
  if (!scrollTimer) return;
  clearTimeout(scrollTimer);
  scrollTimer = undefined;
  if (document.documentElement.scrollHeight === lastHeight) measure();
  clearTimeout(scrollTimer);
  scrollTimer = undefined;
}

/** Start once, before all other events. */
export function startAnalytics(): void {
  gtag("js", new Date());
  gtag("config", ID, { send_page_view: false });
  // before the page reacts to them
  document.addEventListener("click", onclick, true);
  document.addEventListener("change", onchange, true);
  document.addEventListener("input", oninput, true);
  for (const type of INPUTS)
    addEventListener(type, () => (isUsed = true), { passive: true });
  addEventListener("scroll", onscroll, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) sendWaiting();
  });
  if (!HOSTS.includes(location.hostname)) return;
  // the events wait until this loads, which is after the page
  const load = () =>
    setTimeout(() => {
      const script = document.createElement("script");
      script.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`;
      document.head.append(script);
    }, 1000);
  if (document.readyState === "complete") load();
  else addEventListener("load", load, { once: true });
}
