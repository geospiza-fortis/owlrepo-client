<script>
  import { loadScript } from "#lib/scripts.js";
  import { themeColor } from "#lib/theme.js";
  import { merge } from "lodash-es";

  /**
   * The only place that uses Plotly. "chart" makes the traces and the layout, which
   * needs a browser. "label" says what it shows to screen readers.
   * "height" is a number of pixels, or a length in CSS that can depend on the screen.
   * @type {{ chart: () => { traces: object[], layout: object }, label: string, height?: number | string }}
   */
  let { chart, label, height = 450 } = $props();
  let element = $state();
  let failed = $state(false);

  function siteLayout() {
    const axis = () => ({
      gridcolor: themeColor("--owl-grid"),
      zeroline: false,
    });
    return {
      // else Plotly fills the element
      height: typeof height === "number" ? height : undefined,
      font: {
        color: themeColor("--bs-white"),
        family: getComputedStyle(element).fontFamily,
      },
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      hoverlabel: { bgcolor: themeColor("--owl-hover-box") },
      bargap: 0.08,
      // fingers scroll the page
      dragmode: matchMedia("(pointer: coarse)").matches ? false : "zoom",
      margin: { l: 50, r: 0, t: 20, b: 50 },
      // else the first one is on the 0 of the other axis
      xaxis: { ...axis(), ticklabelstandoff: 5 },
      yaxis: axis(),
    };
  }

  // Plotly shows the values on this event. The mouse that browsers imitate after a
  // tap can leave the chart again, which hides them. The legend needs that mouse.
  function keepValues(event) {
    if (event.cancelable && event.target.closest(".nsewdrag"))
      event.preventDefault();
  }

  $effect(() => {
    const drawing = element;
    const { traces, layout } = chart();
    const fullLayout = merge(siteLayout(), layout);
    let outdated = false;
    loadScript("https://cdn.plot.ly/plotly-cartesian-4.4.0.min.js")
      .then(() => {
        if (outdated) return;
        failed = false;
        return window.Plotly.newPlot(drawing, traces, fullLayout, {
          responsive: true,
          displayModeBar: false,
          doubleClick: "reset",
        });
      })
      .catch((err) => {
        console.error(err);
        failed = true;
      });
    return () => {
      outdated = true;
      window.Plotly?.purge(drawing);
    };
  });
</script>

{#if failed}
  <p role="alert">The chart could not be loaded.</p>
{/if}
<!-- keep the space free, so that the page does not jump when the plot loads -->
<div
  class="plot"
  role="img"
  aria-label={label}
  bind:this={element}
  style:--height={typeof height === "number" ? `${height}px` : height}
  ontouchend={keepValues}
></div>

<style>
  .plot {
    height: var(--height);
  }
</style>
