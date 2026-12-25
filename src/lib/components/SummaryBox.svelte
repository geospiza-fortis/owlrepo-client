<script>
  import { describeSummary, summaryFigure } from "#lib/chart/summary.js";
  import Plot from "./Plot.svelte";

  /**
   * The box plot of one search that has prices.
   * @type {{ summary: import("#lib/prices.js").PriceSummary }}
   */
  let { summary } = $props();
</script>

<Plot
  label={describeSummary(summary)}
  height={95}
  figure={(size) => summaryFigure(summary, size)}
/>
