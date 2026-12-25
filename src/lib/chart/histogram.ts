// The prices of single results
import { max, min, quantile } from "simple-statistics";
import { dropOutliers } from "../prices.js";
import { formatPrice } from "../utils.js";
import {
  boxTraces,
  colors,
  numbers,
  roundStep,
  type Figure,
  type Size,
} from "./theme.js";

/** With fewer prices, each one is a dot, because bars would look like more. */
export const ENOUGH = 20;

/**
 * Bins from round prices. The width follows the rule of Freedman and Diaconis,
 * which depends on the middle half of the prices and not on the extreme ones.
 *
 * Shops often ask a little less than a round price, such as 499,999 for 500,000. So
 * each bin starts 2% early.
 */
export function roundBins(prices: number[]) {
  const [low, high] = [min(prices), max(prices)];
  const middle = quantile(prices, 0.75) - quantile(prices, 0.25);
  const ideal = (2 * middle) / Math.cbrt(prices.length);
  const size = roundStep(Math.max(ideal, (high - low) / 24) || high / 10);
  const start = (price: number) =>
    (Math.floor(price / size + 0.02) - 0.02) * size;
  return { start: start(low), end: start(high) + size, size };
}

/** A box plot without outliers, and below it all prices as bars or dots. */
export function histogramFigure(
  prices: number[],
  cutoff: number,
  { width }: Size,
): Figure {
  const marker = { color: colors().outline };
  const clean = dropOutliers(prices, cutoff);
  // the same numbers as in the table
  const [p0, p25, p50, p75, p100] = [0, 0.25, 0.5, 0.75, 1].map((share) =>
    quantile(clean, share),
  );
  // a misread price would put all others into one bin
  const highest = Math.max(2 * quantile(prices, 0.75), p100);
  const shown = prices
    .filter((price) => price <= highest)
    .sort((a, b) => a - b);
  const hidden = prices.length - shown.length;
  const isFew = shown.length < ENOUGH;
  const xbins = roundBins(shown);
  const [low, high] = isFew
    ? [shown[0], shown[shown.length - 1]]
    : [xbins.start, xbins.end];
  const space = (high - low) * 0.05 || high / 10;
  return {
    notes: [
      `${isFew ? "Each dot is one price" : "The bars count the prices"}. The box leaves out outliers.`,
      ...(hidden
        ? [`${hidden} higher than shown, up to ${formatPrice(max(prices))}`]
        : []),
    ],
    traces: [
      isFew
        ? {
            // from low to high, so that no dot covers another
            x: shown,
            y: shown.map((_, i) => i),
            mode: "markers",
            marker,
            hoverinfo: "x",
          }
        : {
            type: "histogram",
            x: shown,
            xbins,
            marker,
            hovertemplate: "%{y} results<extra></extra>",
          },
      ...boxTraces([{ p0, p25, p50, p75, p100 }], [0], {
        isFlat: true,
        size: 20,
      }).map((trace) => ({ ...trace, yaxis: "y2", hoverinfo: "skip" })),
    ],
    layout: {
      margin: { l: 30, r: 20, t: 5, b: 22 },
      xaxis: {
        ...numbers([low - space, high + space], (width - 50) / 55),
        fixedrange: true,
        hoverformat: ",.0f",
        showgrid: false,
      },
      yaxis: {
        fixedrange: true,
        domain: [0, 0.75],
        nticks: 4,
        showticklabels: !isFew,
        showgrid: !isFew,
      },
      yaxis2: { domain: [0.8, 1], visible: false, fixedrange: true },
    },
  };
}
