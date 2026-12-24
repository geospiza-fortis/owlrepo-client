<script>
  import { isNumber } from "#lib/missing.js";
  import { dropOutliers, generateSummary } from "#lib/prices.js";
  import { summaryColumns } from "./columns.js";
  import DataTable from "#lib/components/ui/DataTable.svelte";
  import { formatTime } from "#lib/utils.js";
  import Plot from "#lib/components/Plot.svelte";

  /**
   * @typedef {Object} Props
   * @property {any} key
   * @property {any} data
   * @property {number} [outlierCutoff]
   */

  /** @type {Props} */
  let { key, data, outlierCutoff = 3 } = $props();

  function transformPlot(data) {
    return [
      {
        y: dropOutliers(
          data.map((row) => row.price),
          outlierCutoff,
        ),
        type: "box",
        name: "prices",
      },
    ];
  }

  // the same words as in the other tables
  const LABELS = { p50: "median", mean: "average", stddev: "std" };

  let hasPrices = $derived(data.some((row) => isNumber(row.price)));

  function transformTable(data) {
    let prices = data.map((row) => row.price);
    let cleanPrices = dropOutliers(prices, outlierCutoff);

    let summary = generateSummary(prices);
    let cleanSummary = generateSummary(cleanPrices);

    let result = [];
    for (let i = 0; i < summary.length; i++) {
      result.push({
        key: LABELS[summary[i].key] ?? summary[i].key,
        raw: summary[i].value,
        clean: cleanSummary[i].value,
      });
    }
    return result;
  }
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
    <DataTable
      data={transformTable(data)}
      options={{ columns: summaryColumns }}
    />
  </div>
  <div class="col-sm-5">
    {#if hasPrices}
      <Plot
        {data}
        transform={transformPlot}
        layout={{ title: { text: "Price Box Plot" } }}
      />
    {:else}
      <p>No price could be read.</p>
    {/if}
  </div>
</div>
