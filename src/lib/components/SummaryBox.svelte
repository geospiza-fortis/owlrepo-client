<script>
  import { summaryChart } from "#lib/charts.js";
  import Plot from "./Plot.svelte";

  /** The box plot of one search that has prices. */
  let { summary } = $props();

  const exact = (price) => Math.round(price).toLocaleString("en");
</script>

<Plot
  label="Median {exact(summary.p50)}, typical range {exact(
    summary.p25,
  )} to {exact(summary.p75)}, lowest {exact(summary.p0)}, highest {exact(
    summary.p100,
  )}, average {exact(summary.mean)}"
  height={95}
  chart={() => summaryChart(summary)}
/>
