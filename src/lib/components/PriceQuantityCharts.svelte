<script>
  import Plot from "./Plot.svelte";
  import { themeColor } from "#lib/theme.js";
  import { isNumber } from "#lib/missing.js";
  import { dropOutliersBy, typicalLimit, validSearches } from "#lib/prices.js";

  /**
   * @typedef {Object} Props
   * @property {any} [data]
   * @property {any} search_item_name
   * @property {any} [layout]
   * @property {boolean} [showTitle]
   */

  /** @type {Props} */
  let { data = [], search_item_name, layout = {}, showTitle = true } = $props();

  const id = $props.id();
  let chartMode = $state("band");
  let outlierCutoff = $state(3);
  let showTooltip = $state(false);

  const outlierOptions = [
    { value: 0, label: "Off" },
    { value: 2, label: "2 (strict)" },
    { value: 3, label: "3 (default)" },
    { value: 5, label: "5 (loose)" },
  ];

  let valid = $derived(validSearches(data, search_item_name));
  let priced = $derived(valid.filter((item) => isNumber(item.p50)));
  // searches without a price only count for the search results
  let shownPriced = $derived(
    outlierCutoff > 0
      ? dropOutliersBy(priced, (item) => item.p50, outlierCutoff)
      : priced,
  );
  let shown = $derived.by(() => {
    if (priced.length === valid.length) return shownPriced;
    const kept = new Set(shownPriced);
    return valid.filter((item) => kept.has(item) || !isNumber(item.p50));
  });

  let totalCount = $derived(priced.length);
  let filteredCount = $derived(priced.length - shownPriced.length);

  function secondaryTraces(items) {
    return [
      {
        x: items.map((item) => new Date(item.search_item_timestamp)),
        y: items.map((item) => item.search_results),
        name: "search_results",
        mode: "lines+markers",
        xaxis: "x",
        yaxis: "y2",
      },
      {
        x: items.map((item) => new Date(item.search_item_timestamp)),
        y: items.map((item) => item.sum_bundle),
        name: "sum_bundle",
        mode: "lines+markers",
        xaxis: "x",
        yaxis: "y2",
        visible: "legendonly",
      },
    ];
  }

  function transformLine() {
    let items = shownPriced;
    let x = items.map((item) => new Date(item.search_item_timestamp));
    let prices = ["p0", "p25", "p50", "p75", "p100"].map((label) => ({
      x: x,
      y: items.map((item) => item[label]),
      name: { p0: "min", p50: "median", p100: "max" }[label] ?? label,
      mode: "lines+markers",
      visible: label == "p50" ? true : "legendonly",
    }));
    return [...prices, ...secondaryTraces(shown)];
  }

  function transformBand() {
    let items = shownPriced;
    let x = items.map((item) => new Date(item.search_item_timestamp));
    let xRev = [...x].reverse();
    const band = themeColor("--owl-band");
    const bandColor = (opacity) => `rgba(${band}, ${opacity})`;
    return [
      // outer band: p0 lower edge, p100 upper edge filled back
      {
        x: x.concat(xRev),
        y: items
          .map((item) => item.p0)
          .concat([...items].reverse().map((item) => item.p100)),
        fill: "toself",
        fillcolor: bandColor(0.15),
        line: { color: "transparent" },
        name: "min–max",
        showlegend: true,
        hoverinfo: "skip",
      },
      // inner band: p25 lower edge, p75 upper edge filled back
      {
        x: x.concat(xRev),
        y: items
          .map((item) => item.p25)
          .concat([...items].reverse().map((item) => item.p75)),
        fill: "toself",
        fillcolor: bandColor(0.35),
        line: { color: "transparent" },
        name: "p25–p75",
        showlegend: true,
        hoverinfo: "skip",
      },
      // median line
      {
        x: x,
        y: items.map((item) => item.p50),
        mode: "lines+markers",
        line: { color: bandColor(1), width: 2 },
        name: "median",
      },
      ...secondaryTraces(shown),
    ];
  }

  // Zooming out still shows the prices above this
  function priceRange() {
    if (chartMode !== "band" || outlierCutoff === 0) return {};
    let limit = typicalLimit(shownPriced);
    return limit === null ? {} : { range: [0, limit] };
  }

  let transformFn = $derived(
    chartMode === "band" ? transformBand : transformLine,
  );

  let price_layout = $derived({
    ...(showTitle
      ? {
          title: {
            text: `${search_item_name || "Unknown item"} over time`,
            font: { size: 14 },
          },
        }
      : {}),
    legend: { orientation: "h" },
    yaxis: {
      title: { text: "price" },
      ...priceRange(),
    },
    yaxis2: {
      title: { text: "count" },
    },
    grid: {
      rows: 2,
      columns: 1,
      subplots: ["xy", "xy2"],
      roworder: "top to bottom",
    },
    margin: {
      l: 50,
      r: 0,
      b: 0,
      t: showTitle ? 100 : 20,
    },
  });
</script>

<div class="d-flex flex-wrap align-items-center row-gap-2 mb-2">
  <div class="btn-group btn-group-sm">
    <button
      class="btn"
      class:btn-primary={chartMode === "band"}
      class:btn-outline-primary={chartMode !== "band"}
      onclick={() => (chartMode = "band")}
    >
      Band
    </button>
    <button
      class="btn"
      class:btn-primary={chartMode === "line"}
      class:btn-outline-primary={chartMode !== "line"}
      onclick={() => (chartMode = "line")}
    >
      Line
    </button>
  </div>
  <div class="d-flex align-items-center ms-3 position-relative">
    <label class="me-2 mb-0 small" for={id}>Filter outliers</label>
    <select
      class="form-select form-select-sm"
      style="width: auto;"
      bind:value={outlierCutoff}
      {id}
    >
      {#each outlierOptions as opt}
        <option value={opt.value}>{opt.label}</option>
      {/each}
    </select>
    <span
      class="help ms-2 text-muted"
      onmouseenter={() => (showTooltip = true)}
      onmouseleave={() => (showTooltip = false)}>&#9432;</span
    >
    {#if showTooltip}
      <div class="tooltip-overlay">
        <div class="tooltip-content">
          Removes timestamps with anomalous median prices using
          <a
            href="https://eurekastatistics.com/using-the-median-absolute-deviation-to-find-outliers/"
            target="_blank"
            rel="noopener"
          >
            Median Absolute Deviation (MAD)</a
          >. Lower values filter more aggressively.
        </div>
      </div>
    {/if}
  </div>
  {#if filteredCount > 0}
    <span class="ms-3 small text-muted mb-0"
      >{filteredCount} of {totalCount} points filtered</span
    >
  {/if}
</div>

<Plot
  {data}
  transform={transformFn}
  layout={{
    ...price_layout,
    ...layout,
  }}
/>

<style>
  .help {
    cursor: help;
  }
  .tooltip-overlay {
    position: absolute;
    top: 100%;
    left: 0;
    z-index: 1000;
    background-color: var(--owl-hover-box);
    border-radius: 4px;
    width: 300px;
  }
  .tooltip-content {
    color: var(--bs-white);
    padding: 0.5em;
    font-size: 0.85rem;
  }
</style>
