<script>
  import { loadPlotly } from "$lib/scripts.js";
  import { merge } from "lodash-es";
  let { data, transform = (res) => res, layout = {} } = $props();
  let plotElement = $state();

  let darkStyle = {
    font: {
      color: "#fff",
    },
    paper_bgcolor: "#222222",
    plot_bgcolor: "#222222",
    xaxis: {
      gridcolor: "#333",
    },
    yaxis: {
      gridcolor: "#333",
    },
    yaxis2: {
      gridcolor: "#333",
    },
  };

  $effect(() => {
    if (!plotElement || !data || !layout) return;
    const traces = transform(data);
    const plotLayout = merge(
      { margin: { l: 50, r: 0, b: 50 } },
      darkStyle,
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
<div bind:this={plotElement} style:min-height="{layout?.height ?? 450}px"></div>
