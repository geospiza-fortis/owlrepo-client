// The one look of all charts, and what a chart is made of. Plot.svelte draws them.
import { themeColor } from "../theme.js";

export type Key = "p0" | "p25" | "p50" | "p75" | "p100";
export type Box = Record<Key, number>;
export type Range = [from: number, to: number];

/** What a chart shows for one place on the x axis. */
export interface Point {
  x: number;
  /** where to put a dot, if there is a price */
  y: number | null;
  title: string;
  rows: [name: string, value: string | number][];
  note?: string;
}

export interface Size {
  /** in pixels */
  width: number;
  /** the part to show, for a chart that can be zoomed */
  x: Range;
}

export interface Figure {
  traces: object[];
  layout: {
    margin: { l: number; r: number; t: number; b: number };
    xaxis: { range?: Range; [name: string]: unknown };
    yaxis: { range?: Range; [name: string]: unknown };
    [name: string]: unknown;
  };
  /** the values that a chart with zoom shows */
  points?: Point[];
  /** short texts below the chart */
  notes?: string[];
}

const UNITS: [size: number, name: string][] = [
  [1e9, "b"],
  [1e6, "m"],
  [1e3, "k"],
];

/** As short as possible without changing the value, for example 1.5m. */
export function formatTick(value: number, highest = value): string {
  const size = Math.abs(value);
  const isPlain = Math.abs(highest) < 1e4;
  const [divisor, name] = (!isPlain && UNITS.find(([n]) => size >= n)) || [
    1,
    "",
  ];
  return `${(value / divisor).toLocaleString("en", { maximumFractionDigits: 4 })}${name}`;
}

/** The next higher step of 1, 2, 2.5 or 5. */
export function roundStep(rough: number): number {
  if (!(rough > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const factor = [1, 2, 2.5, 5].find((n) => n * power >= rough * 0.999);
  return (factor ?? 10) * power;
}

export function ticks([from, to]: Range, count: number): number[] {
  const step = roundStep((to - from) / count);
  const first = Math.ceil(from / step - 1e-9);
  const length = Math.max(0, Math.floor(to / step + 1e-9) - first + 1);
  // without the error of adding fractions
  return Array.from({ length }, (_, i) =>
    Number(((first + i) * step).toPrecision(12)),
  );
}

/** An axis with round numbers. */
export function numbers(range: Range, count: number) {
  const tickvals = ticks(range, count);
  const ticktext = tickvals.map((value) => `${formatTick(value, range[1])} `);
  return { range, tickvals, ticktext };
}

export function colors() {
  const blue = themeColor("--owl-chart");
  return {
    outline: `rgb(${blue})`,
    typical: `rgba(${blue}, 0.5)`,
    median: themeColor("--owl-chart-median"),
    quiet: themeColor("--owl-quiet-line"),
    text: themeColor("--owl-quiet-text"),
    strong: themeColor("--bs-white"),
    background: themeColor("--bs-body-bg"),
  };
}

export function baseLayout() {
  const color = colors();
  const font = { family: "Lato, sans-serif", size: 12, color: color.text };
  const axis = { gridcolor: themeColor("--owl-grid"), zeroline: false };
  return {
    font,
    // the box on Home has another background than the page
    paper_bgcolor: "transparent",
    plot_bgcolor: "transparent",
    showlegend: false,
    bargap: 0.08,
    // copies, because the layout of a chart is added to them
    xaxis: { ...axis },
    yaxis: { ...axis },
    hoverlabel: {
      bgcolor: themeColor("--owl-hover-box"),
      bordercolor: themeColor("--owl-line"),
      font: { ...font, size: 13, color: color.strong },
    },
  };
}

export const strong = (text: string) =>
  `<b><span style="font-size: 13px; color: ${colors().strong}">${text}</span></b>`;

/** A text without an arrow. The shifts are in pixels, to the right and up. */
export const label = (
  text: string,
  xshift: number,
  yshift: number,
  xanchor = "center",
) => ({
  text,
  xshift,
  yshift,
  xanchor,
  align: xanchor,
  yanchor: "middle",
  showarrow: false,
});

interface BoxLook {
  isFlat?: boolean;
  /** of the box, in pixels */
  size: number;
  /** of the box, in the unit of its axis */
  width?: number;
  line?: number;
  /** the lines at the ends of the whiskers */
  ends?: number;
}

/**
 * Boxes from the five numbers of each. The whiskers end at the lowest and the
 * highest price, unlike those of most box plots.
 */
export function boxTraces(
  boxes: Box[],
  positions: unknown[],
  { isFlat = false, size, width, line = 1.5, ends = 0.5 }: BoxLook,
): Record<string, unknown>[] {
  const color = colors();
  const [value, position] = isFlat ? ["x", "y"] : ["y", "x"];
  const all = (key: Key) => boxes.map((box) => box[key]);
  return [
    {
      type: "box",
      orientation: isFlat ? "h" : "v",
      [position]: positions,
      name: "",
      lowerfence: all("p0"),
      q1: all("p25"),
      median: all("p50"),
      q3: all("p75"),
      upperfence: all("p100"),
      fillcolor: color.typical,
      line: { color: color.outline, width: line },
      whiskerwidth: ends,
      width,
    },
    // also visible on the edge of a box
    {
      mode: "markers",
      [position]: positions,
      [value]: all("p50"),
      hoverinfo: "skip",
      cliponaxis: false,
      marker: {
        symbol: isFlat ? "line-ns-open" : "line-ew-open",
        size: size / 1.4,
        color: color.median,
        line: { width: line + 0.5, color: color.median },
      },
    },
  ];
}
