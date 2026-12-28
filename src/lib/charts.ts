// What Plot.svelte draws: the traces and the layout of Plotly
import { groupBy } from "lodash-es";
import { median } from "simple-statistics";
import type { ChartConfig } from "./components/explore/share.js";
import type { PriceSummary } from "./prices.js";
import { themeColor } from "./theme.js";
import { formatPrice } from "./utils.js";

type Key = "p0" | "p25" | "p50" | "p75" | "p100";
/** A search, or a month, of which the prices are known. */
type Priced = PriceSummary & Record<Key, number>;

const GAP = 60 * 24 * 3600 * 1000;

const range = (low: number, high: number) =>
  `${formatPrice(low)} – ${formatPrice(high)}`;
const describe = (item: Priced & { searches?: number }) =>
  [
    `median ${formatPrice(item.p50)}`,
    `typical range ${range(item.p25, item.p75)}`,
    `lowest to highest ${range(item.p0, item.p100)}`,
    `${item.searches ? "searches" : "results"} ${item.searches ?? item.search_results}`,
  ].join("<br>");

/** Plotly ends a line at null. */
const withGaps = <T>(lines: T[][]) => lines.flatMap((line) => [...line, null]);

function boxTrace(items: Priced[]) {
  const color = themeColor("--owl-chart");
  const values = (key: Key) => items.map((item) => item[key]);
  return {
    type: "box",
    lowerfence: values("p0"),
    q1: values("p25"),
    median: values("p50"),
    q3: values("p75"),
    upperfence: values("p100"),
    fillcolor: `rgba(${color}, 0.5)`,
    line: { color: `rgb(${color})`, width: 1 },
    hoverinfo: "skip",
  };
}

/** Without a search for a long time, the price in between is not known. */
function splitAtGaps(searches: Priced[]): Priced[][] {
  const time = (item: Priced) => Date.parse(item.search_item_timestamp);
  const runs: Priced[][] = [];
  searches.forEach((item, i) => {
    if (!i || time(item) - time(searches[i - 1]) > GAP) runs.push([]);
    runs[runs.length - 1].push(item);
  });
  return runs;
}

/** The typical search of each month, with its real lowest and highest price. */
export function toMonths(searches: Priced[]) {
  const months = groupBy(searches, (item) =>
    item.search_item_timestamp.slice(0, 7),
  );
  return Object.entries(months).map(([month, items]) => {
    const values = (key: Key) => items.map((item) => item[key]);
    return {
      ...items[0],
      search_item_timestamp: `${month}-16`,
      searches: items.length,
      p0: Math.min(...values("p0")),
      p25: median(values("p25")),
      p50: median(values("p50")),
      p75: median(values("p75")),
      p100: Math.max(...values("p100")),
    };
  });
}

function medianTrace(lines: Priced[][]) {
  const items = withGaps(lines);
  return {
    name: "median",
    x: items.map((item) => item?.search_item_timestamp ?? null),
    y: items.map((item) => item?.p50 ?? null),
    text: items.map((item) => item && describe(item)),
    hovertemplate: "%{text}<extra></extra>",
    mode: "lines+markers",
    line: { color: themeColor("--owl-chart-median"), width: 2 },
    // a single search has no line
    marker: {
      size: items.map((_, i) => (items[i - 1] || items[i + 1] ? 0 : 6)),
    },
  };
}

function bandTraces(searches: Priced[]) {
  const runs = splitAtGaps(searches);
  const edge = (items: Priced[], key: Key) =>
    items.map((item) => [item.search_item_timestamp, item[key]]);
  const outline = withGaps(
    runs.map((run) => [
      ...edge(run, "p25"),
      ...edge([...run].reverse(), "p75"),
    ]),
  );
  const color = `rgba(${themeColor("--owl-chart")}, 0.5)`;
  return [
    {
      name: "typical range",
      x: outline.map((point) => point && point[0]),
      y: outline.map((point) => point && point[1]),
      mode: "lines",
      fill: "toself",
      fillcolor: color,
      line: { color, width: 1 },
      hoverinfo: "skip",
    },
    medianTrace(runs),
  ];
}

function monthTraces(searches: Priced[]) {
  const months = toMonths(searches);
  return [
    {
      ...boxTrace(months),
      name: "typical range, lowest to highest",
      x: months.map((item) => item.search_item_timestamp),
      width: GAP / 3,
      whiskerwidth: 0,
    },
    // as wide as the box
    medianTrace(
      months.map((item) =>
        ["06", "16", "26"].map((day) => ({
          ...item,
          search_item_timestamp: item.search_item_timestamp.slice(0, 8) + day,
        })),
      ),
    ),
  ];
}

/** The prices over time, oldest first. "from" and "to" are dates. */
export function historyChart(
  searches: Priced[],
  options: {
    isBox: boolean;
    hideUnusual: boolean;
    from: string;
    to: string;
    latest?: number;
    isSmall?: boolean;
  },
) {
  const { isBox, hideUnusual, from, to, latest, isSmall } = options;
  const shown = searches.filter(
    ({ search_item_timestamp: time }) => time >= from && time <= to,
  );
  const highest = Math.max(latest ?? 1, ...shown.map((item) => item.p100));
  // unusual medians are already left out
  const typical = 1.5 * Math.max(latest ?? 1, ...shown.map((item) => item.p50));
  const end = hideUnusual ? Math.min(highest, typical) : highest;
  return {
    traces: [
      ...(isBox ? monthTraces(searches) : bandTraces(searches)),
      {
        x: [from, to],
        y: [latest, latest],
        text: ["", isSmall ? "" : `<b>${formatPrice(latest)}</b><br>latest`],
        textposition: "middle right",
        // the text is next to the chart
        cliponaxis: false,
        mode: "lines+text",
        line: {
          color: themeColor("--owl-chart-median"),
          width: 1,
          dash: "dash",
        },
        showlegend: false,
        hoverinfo: "skip",
      },
    ],
    layout: {
      hovermode: "x unified",
      hoverdistance: -1,
      showlegend: !isSmall,
      legend: { orientation: "h", y: 1, yanchor: "bottom" },
      margin: isSmall
        ? { l: 42, r: 8, t: 8, b: 20 }
        : { l: 42, r: 52, t: 30, b: 30 },
      xaxis: {
        type: "date",
        range: [from, to],
        hoverformat: isBox ? "%b %Y" : "%Y-%m-%d",
        showgrid: false,
        showspikes: false,
      },
      yaxis: {
        range: [0, 1.05 * end],
        fixedrange: true,
        nticks: isSmall ? 3 : 0,
      },
    },
  };
}

/** The box plot of one search. The dashed diamond is the average and its spread. */
export function summaryChart(item: Priced) {
  const { p0, p25, p50, p75, p100, mean, std } = item;
  const spread = [(mean ?? p50) - (std ?? 0), (mean ?? p50) + (std ?? 0)];
  const low = Math.min(p0, spread[0]);
  // one shop that asks far more does not make the box too small to read
  const high = Math.min(Math.max(p100, spread[1]), 3 * p75);
  const space = (high - low) / 18 || high / 10;
  const [from, to] = [low - space, high + space];

  const text = (x: number, yshift: number, name: string, value: string) => {
    const place = (x - from) / (to - from);
    const xanchor = place < 0.3 ? "left" : place > 0.7 ? "right" : "center";
    return { x, xanchor, yshift, text: `${name} <b>${value}</b>` };
  };
  const side = (x: 0 | 1, name: string, value: number) => ({
    x,
    xref: "paper",
    xanchor: x ? "left" : "right",
    yshift: -6,
    text: `<b>${formatPrice(value)}</b><br>${name}`,
  });
  return {
    traces: [
      {
        ...boxTrace([item]),
        y: [0],
        orientation: "h",
        mean: [mean],
        sd: [std],
        line: { color: `rgb(${themeColor("--owl-chart")})`, width: 2 },
      },
      {
        x: [p50],
        y: [0],
        mode: "markers",
        marker: {
          symbol: "line-ns",
          size: 26,
          line: { color: themeColor("--owl-chart-median"), width: 3 },
        },
        hoverinfo: "skip",
      },
    ],
    layout: {
      showlegend: false,
      margin: { l: 42, r: 42, t: 10, b: 22 },
      xaxis: { range: [from, to], nticks: 5, fixedrange: true },
      yaxis: { range: [-0.76, 0.5], visible: false, fixedrange: true },
      annotations: [
        text(p50, 24, "median", formatPrice(p50)),
        text((p25 + p75) / 2, -28, "typical range", range(p25, p75)),
        side(0, "lowest", p0),
        side(1, "highest", p100),
      ].map((label) => ({ ...label, y: 0, showarrow: false })),
    },
  };
}

/** A histogram with its box plot above. */
export function histogramChart(prices: number[]) {
  // 499,999 belongs to 500,000
  const x = prices.map((price) => Number(price.toPrecision(4)));
  const marker = { color: `rgb(${themeColor("--owl-chart")})` };
  return {
    traces: [
      { type: "histogram", x, marker, hoverinfo: "x+y" },
      {
        type: "box",
        x,
        yaxis: "y2",
        marker,
        boxpoints: false,
        hoverinfo: "skip",
      },
    ],
    layout: {
      showlegend: false,
      margin: { l: 30, r: 10, t: 5, b: 25 },
      xaxis: { fixedrange: true, showgrid: false },
      yaxis: { fixedrange: true, domain: [0, 0.75] },
      yaxis2: { fixedrange: true, domain: [0.8, 1], visible: false },
    },
  };
}

export const isItem = (column: string) => /^(search_)?item$/.test(column);

/** The results of a query in Explore, as people chose, or null if that does not work. */
export function resultsChart(
  results: { columns: string[]; rows: unknown[][] },
  config: ChartConfig,
) {
  const column = (name: unknown) => results.columns.indexOf(name as string);
  const values = (name: unknown, rows = results.rows) =>
    rows.map((row) => row[column(name)]);
  const { x, y, color, type } = config;
  const layout = {
    xaxis: { title: { text: x }, automargin: true },
    yaxis: { title: { text: type === "histogram" ? "count" : y } },
  };

  // the quartiles are already in the results
  if (type === "whisker") {
    const keys = ["lowerfence", "q1", "median", "q3", "upperfence"];
    const names = keys.map((key) => config[key] || key);
    if ([x, ...names].some((name) => column(name) === -1)) return null;
    const box = keys.map((key, i) => [key, values(names[i])]);
    const trace = { type: "box", x: values(x), ...Object.fromEntries(box) };
    return { traces: [trace], layout };
  }

  if (column(x) === -1 || (column(y) === -1 && type !== "histogram"))
    return null;
  const groups = groupBy(results.rows, (row) => row[column(color)] ?? "");
  // the names of items are long, so each has a line
  const isRows = type === "bar" && isItem(x) && results.rows.length <= 50;
  const traces = Object.entries(groups).map(([name, rows]) => ({
    name,
    x: values(isRows ? y : x, rows),
    ...(type !== "histogram" && { y: values(isRows ? x : y, rows) }),
    orientation: isRows ? "h" : undefined,
    type: type === "line" ? "scatter" : type,
    mode: { line: "lines", scatter: "markers" }[type],
  }));
  if (!isRows) return { traces, layout };
  return {
    traces,
    height: 60 + 22 * results.rows.length,
    layout: {
      margin: { l: 0, r: 10, t: 0, b: 40 },
      // on a phone, the longest names need more space than Plotly leaves them
      minreducedwidth: 40,
      xaxis: { title: { text: y } },
      yaxis: {
        autorange: "reversed",
        automargin: true,
        dtick: 1,
        showgrid: false,
      },
    },
  };
}
