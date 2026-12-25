// The charts of Explore, for any columns
import type { ChartConfig } from "../components/explore/share.js";
import { isNumber } from "../missing.js";
import { roundBins } from "./histogram.js";
import type { Figure } from "./theme.js";

const TRACES: Record<string, object> = {
  line: { mode: "lines" },
  scatter: { mode: "markers" },
  box: { type: "box" },
  bar: { type: "bar" },
  histogram: { type: "histogram" },
};
/** The columns of a box plot that is already calculated. */
const WHISKER = ["lowerfence", "q1", "median", "q3", "upperfence"];

/** Without a figure if a column is missing. */
export function exploreFigure(
  { columns, rows }: { columns: string[]; rows: any[][] },
  config: ChartConfig,
): Figure | null {
  const values = (name: string | null) => {
    const index = columns.indexOf(name ?? "");
    return index < 0 ? null : rows.map((row) => row[index]);
  };
  const isHistogram = config.type === "histogram";
  const x = values(config.x);
  const groups = config.type === "whisker" ? null : values(config.color);

  let data: Record<string, unknown[] | null>;
  if (config.type === "whisker") {
    const column = (name: string) =>
      values((config[name] as string | undefined) || name);
    data = Object.fromEntries(WHISKER.map((name) => [name, column(name)]));
  } else {
    data = isHistogram ? {} : { y: values(config.y) };
  }
  if (!x || Object.values(data).some((column) => !column)) return null;

  const trace: Record<string, unknown> = {
    ...(TRACES[config.type] ?? { type: "box" }),
  };
  // dates and names get the bins of Plotly
  if (isHistogram && x.length && x.every(isNumber)) trace.xbins = roundBins(x);

  const names = groups?.map((name) => String(name ?? "")) ?? x.map(() => "");
  return {
    traces: [...new Set(names)].map((name) => {
      const own = Object.entries({ x, ...data }).map(([key, column]) => [
        key,
        column!.filter((_, i) => names[i] === name),
      ]);
      return { name, ...trace, ...Object.fromEntries(own) };
    }),
    layout: {
      margin: { l: 50, r: 10, t: 30, b: 40 },
      showlegend: !!groups,
      legend: { orientation: "h", y: 1.02, yanchor: "bottom" },
      barmode: isHistogram ? "stack" : "group",
      xaxis: { title: { text: config.x, standoff: 12 }, automargin: true },
      yaxis: {
        title: { text: isHistogram ? "rows" : config.y },
        automargin: true,
      },
    },
  };
}
