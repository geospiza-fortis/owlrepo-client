<script>
  import { dropOutliers, generateSummary } from "#lib/prices.js";
  import { summaryColumns } from "./columns.js";
  import DataTable from "#lib/components/ui/DataTable.svelte";
  import { formatTime } from "#lib/utils.js";
  import { histogramChart } from "#lib/charts.js";
  import Plot from "#lib/components/Plot.svelte";

  /**
   * @typedef {Object} Props
   * @property {any} key
   * @property {any} data
   * @property {number} [outlierCutoff]
   */

  /** @type {Props} */
  let { key, data, outlierCutoff = 3 } = $props();

  // the same words as in the other tables
  const LABELS = { p50: "median", mean: "average", stddev: "std" };

  let raw = $derived(data.map((row) => row.price));
  let clean = $derived(dropOutliers(raw, outlierCutoff));
  let table = $derived.by(() => {
    const cleanSummary = generateSummary(clean);
    return generateSummary(raw).map(({ key, value }, i) => ({
      key: LABELS[key] ?? key,
      raw: value,
      clean: cleanSummary[i].value,
    }));
  });
</script>

<h3>{key}</h3>
<!-- the space between the columns fits the edge of the page on a phone -->
<div class="row gx-3">
  <div class="col-sm-7">
    <p>Screenshots were taken around {formatTime(data[0].timestamp)}.</p>
    <p>
      {#if data[0].results}
        There are
        <b>{data[0].results}</b>
        search results with {data.length} results ({(
          (data.length / data[0].results) *
          100
        ).toFixed(1)}%) captured.
      {:else}
        {data.length} results were captured.
      {/if}
    </p>
    <DataTable data={table} options={{ columns: summaryColumns }} />
  </div>
  <div class="col-sm-5">
    {#if new Set(clean).size > 1}
      <Plot
        label="How the prices of {key} are spread. The table has the numbers"
        height={220}
        chart={() => histogramChart(clean)}
      />
    {:else}
      <p>
        {clean.length ? "All prices are the same." : "No price could be read."}
      </p>
    {/if}
  </div>
</div>
