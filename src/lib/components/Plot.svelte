<script>
  import { loadPlotly } from "#lib/scripts.js";
  import { themeColor } from "#lib/theme.js";
  import { merge } from "lodash-es";
  let { data, transform = (res) => res, layout = {} } = $props();
  let plotElement = $state();

  function darkStyle() {
    const background = themeColor("--bs-body-bg");
    const gridcolor = themeColor("--owl-grid");
    return {
      font: { color: themeColor("--bs-white") },
      paper_bgcolor: background,
      plot_bgcolor: background,
      xaxis: { gridcolor },
      yaxis: { gridcolor },
      yaxis2: { gridcolor },
    };
  }

  $effect(() => {
    if (!plotElement || !data || !layout) return;
    const traces = transform(data);
    const plotLayout = merge(
      { margin: { l: 50, r: 0, b: 50 } },
      darkStyle(),
      layout,
    );
    let outdated = false;
    loadPlotly()
      .then((Plotly) => {
        if (outdated) return;
        Plotly.newPlot(plotElement, traces, plotLayout, { responsive: true });
      })
      .catch((err) => console.error(err));
    return () => (outdated = true);
  });
</script>

<!-- keep the space free, so that the page does not jump when the plot loads -->
<div
  class="plot"
  bind:this={plotElement}
  style:--height="{layout?.height ?? 450}px"
></div>

<style>
  .plot {
    min-height: var(--height);
  }
</style>
