// The prices of an item over time
import { median } from "simple-statistics";
import { isNumber } from "../missing.js";
import type { PriceSummary } from "../prices.js";
import { formatPrice, formatTime } from "../utils.js";
import {
  boxTraces,
  colors,
  label,
  numbers,
  strong,
  type Box,
  type Figure,
  type Key,
  type Point,
  type Range,
  type Size,
} from "./theme.js";

const DAY = 24 * 3600 * 1000;
const KEYS: Key[] = ["p0", "p25", "p50", "p75", "p100"];

/** In milliseconds. */
export type Search = PriceSummary & { time: number };
/** A search where the prices could be read. */
type Priced = Search & Box;
/** One search, or the searches of a month or longer. */
type TimeBox = Box & { time: number; width: number; searches: Priced[] };

/** Oldest first. */
export function toSearches(items: PriceSummary[]): Search[] {
  return items
    .map((item) => ({
      ...item,
      time: new Date(item.search_item_timestamp).getTime(),
    }))
    .sort((a, b) => a.time - b.time);
}

export const isPriced = (item: Search): item is Priced => isNumber(item.p50);

/** All searches, with some space because a box is wider than its time. */
export function fullRange(searches: Search[]): Range {
  if (!searches.length) return [Date.now() - 30 * DAY, Date.now()];
  const first = searches[0].time;
  const last = searches[searches.length - 1].time;
  const space = (last - first) * 0.03 || 15 * DAY;
  return [first - space, last + space];
}

/** Without a search for 60 days, the price in between is not known. */
export function splitRuns<T extends { time: number }>(searches: T[]): T[][] {
  const runs: T[][] = [];
  searches.forEach((search, i) => {
    if (!i || search.time - searches[i - 1].time > 60 * DAY) runs.push([]);
    runs[runs.length - 1].push(search);
  });
  return runs;
}

const monthName = new Intl.DateTimeFormat("en", {
  month: "short",
  timeZone: "UTC",
});

/**
 * Where the price axis ends. It follows the medians and typical ranges, so that
 * one misread price, or one shop that asks far more, does not make the rest flat.
 */
export function priceEnd(items: Box[], isCut: boolean): number {
  const all = (key: Key) => items.map((item) => item[key]).filter(isNumber);
  const end = Math.max(0, ...KEYS.flatMap(all)) * 1.04 || 1;
  if (!isCut) return end;
  const upper = all("p75").sort((a, b) => a - b);
  // more than 1 in 20 searches decide
  const usual = upper[Math.ceil(upper.length * 0.95) - 1] ?? end;
  return Math.min(end, Math.max(1.1 * Math.max(0, ...all("p50")), 1.6 * usual));
}

/**
 * A box for each search if there is room, else one for each month or quarter.
 *
 * The prices of the single shops are not known here, and the quartiles of all
 * prices cannot be calculated from those of each search. So the box shows a typical
 * search of its time: the median of the medians, and of the 25th and 75th
 * percentiles. The whiskers are the real lowest and highest price.
 */
export function toBoxes(
  priced: Priced[],
  [from, to]: Range,
  plotWidth: number,
): { unit: string; boxes: TimeBox[] } {
  const isInside = ({ time }: Priced) => time >= from && time <= to;
  const visible = priced.filter(isInside);
  const perPixel = (to - from) / plotWidth;
  // searches often come in groups, which would cover each other
  const close = visible.filter(
    ({ time }, i) => i && (time - visible[i - 1].time) / perPixel < 12,
  );
  if (
    close.length <= visible.length * 0.2 &&
    visible.length * 12 <= plotWidth
  ) {
    const room = (plotWidth / Math.max(visible.length, 1)) * 0.6;
    const width = Math.min(14, Math.max(5, room)) * perPixel;
    return {
      unit: "search",
      boxes: visible.map((item) => ({ ...item, width, searches: [item] })),
    };
  }
  const length = (to - from) / (30.4 * DAY);
  const months = length * 8 <= plotWidth ? 1 : 3;
  const groups = new Map<number, Priced[]>();
  for (const search of priced) {
    const date = new Date(search.time);
    const month = date.getUTCFullYear() * 12 + date.getUTCMonth();
    const start = Date.UTC(0, month - 1900 * 12 - (month % months));
    groups.set(start, [...(groups.get(start) ?? []), search]);
  }
  const boxes = [...groups]
    .filter(([, searches]) => searches.some(isInside))
    .map(([start, searches]) => {
      const date = new Date(start);
      const end = date.setUTCMonth(date.getUTCMonth() + months);
      const all = (key: Key) =>
        searches.map((item) => item[key]).filter(isNumber);
      return {
        p0: Math.min(...all("p0")),
        p25: median(all("p25")),
        p50: median(all("p50")),
        p75: median(all("p75")),
        p100: Math.max(...all("p100")),
        time: (start + end) / 2,
        width: (end - start) * 0.65,
        searches,
      };
    });
  return { unit: months === 1 ? "month" : "quarter", boxes };
}

/** For example Mar 2024, or Jan to Mar 2024. */
function periodName(time: number, unit: string): string {
  const date = new Date(time);
  const year = date.getUTCFullYear();
  if (unit === "month") return `${monthName.format(date)} ${year}`;
  const first = Math.floor(date.getUTCMonth() / 3) * 3;
  const name = (index: number) => monthName.format(Date.UTC(year, index));
  return `${name(first)} to ${name(first + 2)} ${year}`;
}

/** What to show for a search, or for the box of a longer time. */
function describe(item: Search | TimeBox, unit: string): Point {
  const between = (low: number | null, high: number | null) => {
    const [from, to] = [formatPrice(low), formatPrice(high)];
    return from === to ? from : `${from} – ${to}`;
  };
  const rows: Point["rows"] = isNumber(item.p50)
    ? [
        ["median", formatPrice(item.p50)],
        ["typical range", between(item.p25, item.p75)],
        ["lowest to highest", between(item.p0, item.p100)],
      ]
    : [];
  if ("searches" in item) {
    const { length } = item.searches;
    return {
      x: item.time,
      y: item.p50,
      title: periodName(item.time, unit),
      rows,
      note:
        length === 1
          ? "From a single search"
          : `Median and range are typical of ${length} searches`,
    };
  }
  rows.push(["results", item.search_results]);
  if (isNumber(item.sum_bundle)) rows.push(["bundle", item.sum_bundle]);
  if (item.num_outlier) rows.push(["outliers left out", item.num_outlier]);
  return {
    x: item.time,
    y: item.p50,
    title: formatTime(item.search_item_timestamp),
    rows,
    note: isNumber(item.p50) ? undefined : "No price could be read",
  };
}

/** Lines between two points each. */
const segments = (lines: [Range, Range][]) => ({
  mode: "lines",
  x: lines.flatMap(([[x1], [x2]]) => [x1, x2, null]),
  y: lines.flatMap(([[, y1], [, y2]]) => [y1, y2, null]),
});

function bandTraces(runs: Priced[][]) {
  const color = colors();
  const single = runs.filter((run) => run.length === 1).map(([item]) => item);
  const edge = runs
    .filter((run) => run.length > 1)
    .flatMap((run) => [
      ...run.map((item) => [item.time, item.p25]),
      ...[...run].reverse().map((item) => [item.time, item.p75]),
      [null, null],
    ]);
  return [
    {
      x: edge.map(([x]) => x),
      y: edge.map(([, y]) => y),
      mode: "lines",
      fill: "toself",
      fillcolor: color.typical,
      line: { width: 0 },
    },
    // a single search has no width, so its band is a bar
    {
      ...segments(
        single.map(({ time, p25, p75 }) => [
          [time, p25],
          [time, p75],
        ]),
      ),
      line: { color: color.typical, width: 7 },
    },
    {
      x: runs.flatMap((run) => [...run.map(({ time }) => time), null]),
      y: runs.flatMap((run) => [...run.map(({ p50 }) => p50), null]),
      mode: "lines",
      line: { color: color.median, width: 1.75 },
    },
    {
      ...segments(
        runs.slice(1).map(([next], i) => {
          const last = runs[i][runs[i].length - 1];
          return [
            [last.time, last.p50],
            [next.time, next.p50],
          ];
        }),
      ),
      line: { color: color.quiet, width: 1.25, dash: "2px,4px" },
    },
    {
      x: single.map(({ time }) => time),
      y: single.map(({ p50 }) => p50),
      mode: "markers",
      cliponaxis: false,
      marker: {
        color: color.median,
        size: 8,
        line: { color: color.background, width: 1 },
      },
    },
  ];
}

export interface Look {
  mode: "band" | "box";
  /** leave out what is far above the other prices */
  isCut: boolean;
  /** the latest median, for a line across the chart */
  latest?: number;
}

export function historyFigure(
  searches: Search[],
  { mode, isCut, latest }: Look,
  size: Size,
): Figure {
  const margin = { l: 42, r: 52, t: 18, b: 28 };
  const plotWidth = size.width - margin.l - margin.r;
  const color = colors();
  let [from, to] = size.x;
  const isInside = ({ time }: { time: number }) => time >= from && time <= to;

  const priced = searches.filter(isPriced);
  const inside = priced.filter(isInside);
  const { unit, boxes } = toBoxes(priced, size.x, plotWidth);
  const isBox = mode === "box";
  const isCombined = isBox && unit !== "search";
  const points = (isCombined ? boxes : searches.filter(isInside)).map((item) =>
    describe(item, unit),
  );

  // from the single searches, so that both looks have the same axis
  const end = Math.max(
    priceEnd(inside.length ? inside : priced, isCut),
    (latest ?? 0) * 1.04,
  );
  const highest = isBox ? "p100" : "p75";
  const above = (isBox ? boxes : inside).filter((item) => item[highest] > end);
  // else a price far above would make its band look like a block
  const clamp = <T extends Box>(item: T): T => ({
    ...item,
    ...Object.fromEntries(KEYS.map((key) => [key, Math.min(item[key], end)])),
  });
  const runs = splitRuns(priced);

  const notes: string[] = [];
  if (searches.length && !points.length) notes.push("No searches in this time");
  if (isCombined)
    notes.push(`Each box is typical of the searches of a ${unit}`);
  if (
    !isBox &&
    runs.some(
      ([next], i) =>
        i && next.time > from && runs[i - 1][runs[i - 1].length - 1].time < to,
    )
  )
    notes.push("Dotted: no searches for 60 days");
  if (above.length) {
    const name = isCombined ? unit : above.length > 1 ? "searche" : "search";
    const top = Math.max(...above.map((item) => item[highest]));
    notes.push(
      `▲ ${above.length} ${name}${above.length > 1 ? "s" : ""} higher than shown, up to ${formatPrice(top)}`,
    );
  }

  // no box is cut at the edge
  if (isBox) {
    from = Math.min(from, ...boxes.map((box) => box.time - box.width / 2));
    to = Math.max(to, ...boxes.map((box) => box.time + box.width / 2));
  }
  const boxWidth = boxes[0]?.width ?? 0;

  return {
    points,
    notes,
    traces: [
      ...(isBox
        ? boxTraces(
            boxes.map(clamp),
            boxes.map(({ time }) => time),
            {
              size: (boxWidth / (to - from)) * plotWidth,
              width: boxWidth,
              // many boxes next to each other: the whiskers matter less
              ends: 0,
            },
          )
        : bandTraces(runs.map((run) => run.map(clamp)))),
      ...(isNumber(latest)
        ? [
            {
              x: [from, to],
              y: [latest, latest],
              mode: "lines",
              line: { color: color.median, width: 1, dash: "6px,4px" },
            },
          ]
        : []),
      {
        x: above.map(({ time }) => time),
        y: above.map(() => end),
        mode: "markers",
        cliponaxis: false,
        marker: { symbol: "triangle-up", size: 9, color: color.outline },
      },
    ],
    layout: {
      margin,
      xaxis: {
        type: "date",
        range: [from, to],
        showgrid: false,
        // else a date at the start is on the 0 of the prices
        ticklabelstandoff: 4,
        nticks: plotWidth / 60,
      },
      yaxis: numbers([0, end], 4),
      annotations: isNumber(latest)
        ? [
            {
              ...label(
                `${strong(formatPrice(latest))}<br>latest`,
                5,
                -7,
                "left",
              ),
              xref: "paper",
              x: 1,
              y: latest,
            },
          ]
        : [],
    },
  };
}
