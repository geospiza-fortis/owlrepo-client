// The box plot of one search
import { isNumber } from "../missing.js";
import type { PriceSummary } from "../prices.js";
import { formatPrice } from "../utils.js";
import {
  boxTraces,
  colors,
  label,
  numbers,
  strong,
  type Box,
  type Figure,
  type Range,
  type Size,
} from "./theme.js";

const exact = (price?: number | null) =>
  price?.toLocaleString("en", { maximumFractionDigits: 0 }) ?? "unknown";
const small = (text: string) => `<span style="font-size: 11px">${text}</span>`;

/** The numbers of the box plot as a text. */
export function describeSummary(item: PriceSummary): string {
  return `Median ${exact(item.p50)}, typical range ${exact(item.p25)} to ${exact(item.p75)}, lowest ${exact(item.p0)}, highest ${exact(item.p100)}, average ${exact(item.mean)}`;
}

/**
 * A box plot, with the average and the standard deviation as a dashed diamond. The
 * values have their own places around it: the median above, the typical range below,
 * and the lowest and highest at the sides. The height is 95 pixels.
 */
export function summaryFigure(
  { mean, std, ...item }: PriceSummary,
  { width }: Size,
): Figure {
  // either all prices are known, or none
  const box = item as Box;
  const { p0, p25, p50, p75, p100 } = box;
  // the diamond can be wider than the whiskers
  const ends = [p0, p100];
  if (isNumber(mean)) ends.push(mean - (std ?? 0), mean + (std ?? 0));
  // one price far above the others does not make the box too small to read
  const limit = p75 + 4 * Math.max(p75 - p25, p75 / 4);
  const low = Math.min(...ends);
  const high = Math.min(limit, Math.max(...ends));
  const isAbove = p100 > high;
  const space = (high - low) / 18 || high / 10;
  const range: Range = [low - space, high + space];

  const margin = { l: 42, r: 42, t: 10, b: 22 };
  const plotWidth = width - margin.l - margin.r;
  const centered = (name: string, value: string, x: number, up: number) => {
    const share = (x - range[0]) / (range[1] - range[0]);
    const left = margin.l + share * plotWidth;
    // about half as wide as the text, to keep it inside of the chart
    const half = `${name} ${value}`.length * 3.4;
    const shift = Math.max(half, Math.min(left, width - half)) - left;
    return { x, ...label(`${name}&nbsp; ${strong(value)}`, shift, up) };
  };
  const side = (name: string, value: number) =>
    `${strong(formatPrice(value))}<br>${small(name)}`;
  const [from, to] = [formatPrice(p25), formatPrice(p75)];
  const texts =
    p0 === p100
      ? [centered("all", formatPrice(p50), p50, 24)]
      : [
          centered("median", formatPrice(p50), p50, 24),
          centered(
            "typical range",
            from === to ? from : `${from} – ${to}`,
            (p25 + p75) / 2,
            -28,
          ),
          { x: low, ...label(side("lowest", p0), -6, -6, "right") },
          isAbove
            ? { x: range[1], ...label(side("highest ▸", p100), 2, -6, "left") }
            : { x: high, ...label(side("highest", p100), 6, -6, "left") },
        ];

  const look = { isFlat: true, size: 26, line: 2 };
  const [boxTrace, mark] = boxTraces([box], [0], look);
  return {
    traces: [{ ...boxTrace, mean: [mean], sd: [std], hoverinfo: "skip" }, mark],
    layout: {
      margin,
      xaxis: {
        ...numbers(range, Math.max(2, plotWidth / 80)),
        tickfont: { color: colors().strong },
        fixedrange: true,
      },
      // more space below for the typical range
      yaxis: {
        range: [-0.76, 0.5],
        tickvals: [0],
        showticklabels: false,
        fixedrange: true,
      },
      annotations: texts.map((text) => ({ ...text, y: 0 })),
    },
  };
}
