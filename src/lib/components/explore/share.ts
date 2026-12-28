/**
 * Versioned share format for SQL Explorer URLs.
 *
 * Encoded as base64 JSON in the URL fragment: #q=<base64>
 * Schema: ./share.schema.json (JSON Schema 2020-12)
 *
 * Version history:
 *   v1 (2026-02-26) — Initial format
 *     { v: 1, sql: string, chart?: ChartConfig }
 *
 * Compatibility rules:
 *   - All payloads MUST include a version field `v`.
 *   - New versions MUST keep v, sql, and chart fields with the same semantics.
 *   - New fields use additionalProperties (both root and ChartConfig allow them).
 *   - Decoders preserve unknown fields from future versions for passthrough.
 *   - ChartConfig.type enum can only be extended, never reduced.
 */

const CURRENT_VERSION = 1;

/** How to show the results of a query. Later versions can have more fields. */
export interface ChartConfig {
  type: string;
  x: string;
  y: string;
  color: string | null;
  [field: string]: unknown;
}

/** What is shared: a query, and a chart unless that is hidden. */
export interface ExplorerState {
  sql: string;
  chart?: unknown;
}

/** A shared link after decoding. Later versions can have more fields. */
export interface SharedState {
  v: number;
  sql: string;
  chart: ChartConfig | null;
  [field: string]: unknown;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}

// btoa and atob only support Latin-1, so encode other characters as UTF-8.
// This is the same as before for plain ASCII.
function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
}

function fromBase64(base64: string): string {
  const text = atob(base64);
  try {
    const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // links from before UTF-8 was supported
    return text;
  }
}

/** The kinds of charts. Add new ones, but keep all for old links. */
export const CHART_TYPES = [
  "scatter",
  "line",
  "bar",
  "box",
  "whisker",
  "histogram",
];

/**
 * Validate and normalize a chart config object.
 * Preserves unknown properties for forward compatibility with future versions.
 * Returns the config if valid, null otherwise.
 */
function validateChart(chart: unknown): ChartConfig | null {
  if (!isObject(chart)) return null;
  const { type, x } = chart;
  // a histogram needs no y
  const y = chart.y ?? (type === "histogram" ? x : null);
  if (typeof type !== "string" || !CHART_TYPES.includes(type)) return null;
  if (typeof x !== "string" || !x) return null;
  if (typeof y !== "string" || !y) return null;
  // color is optional — string or null
  const color = typeof chart.color === "string" ? chart.color : null;
  // Spread unknown properties through for forward compat
  return { ...chart, type, x, y, color };
}

/**
 * Encode explorer state into a URL fragment value (without the #q= prefix).
 * Throws if sql is missing or empty.
 * The chart is omitted if it is hidden or not valid.
 */
export function encode(state: ExplorerState): string {
  if (!state || typeof state.sql !== "string" || !state.sql.trim()) {
    throw new Error("encode: sql is required and must be non-empty");
  }
  const payload: { v: number; sql: string; chart?: ChartConfig } = {
    v: CURRENT_VERSION,
    sql: state.sql,
  };
  if (state.chart) {
    const validated = validateChart(state.chart);
    if (validated) payload.chart = validated;
  }
  return toBase64(JSON.stringify(payload));
}

/**
 * Decode a URL fragment value into explorer state.
 * Requires a version field. Attempts best-effort on future versions.
 * Preserves unknown fields from future versions for passthrough.
 *
 * @param fragment - The raw hash string (e.g. "#q=eyJ...")
 * @returns Decoded state, or null if invalid
 */
export function decode(fragment: string): SharedState | null {
  if (!fragment || !fragment.startsWith("#q=")) return null;

  try {
    const raw: unknown = JSON.parse(fromBase64(fragment.slice(3)));
    if (!isObject(raw)) return null;
    // a later version is fine, the known fields stay the same
    if (typeof raw.v !== "number") return null;

    if (typeof raw.sql !== "string" || !raw.sql.trim()) return null;

    // Spread unknown root fields through for forward compat
    return {
      ...raw,
      v: raw.v,
      sql: raw.sql,
      chart: validateChart(raw.chart),
    };
  } catch {
    return null;
  }
}

/**
 * Build a full shareable URL from explorer state.
 *
 * @param origin - window.location.origin
 * @param pathname - window.location.pathname
 * @returns Full URL with fragment
 */
export function buildShareUrl(
  origin: string,
  pathname: string,
  state: ExplorerState,
): string {
  return `${origin}${pathname}#q=${encode(state)}`;
}
