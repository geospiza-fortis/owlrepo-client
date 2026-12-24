<script>
  import { run } from "svelte/legacy";

  import { summaryBox } from "#lib/missing.js";
  import Plot from "../Plot.svelte";

  /**
   * @typedef {Object} Props
   * @property {any} [table]
   * @property {any} [row]
   */

  /** @type {Props} */
  let { table = null, row = null } = $props();

  let layout = $state();

  function transformPlot(data) {
    if (!data) {
      return [];
    }
    return summaryBox(data);
  }

  // we also keep some analytics in this function, since clicking on a row
  // after searching indicates that the search needs to be reweighted. This
  // is something that can be done with some real world usage.
  function trackEvent(table, row) {
    // a new table can be empty while the row is still from the one before
    let first = table.getRows("active")[0]?.getData();
    if (!first) return;
    let event_data = {
      event_category: "engagement",
      event_label: row.getData().search_item,
      list_head: first.search_item,
      list_position: row.getPosition(true),
    };
    if (event_data.list_position == 0) {
      // ignore data at the head of the list
      return;
    }
    gtag("event", "boxplot_click", event_data);
  }
  run(() => {
    row &&
      (layout = {
        title: { text: row.getData().search_item },
        height: 150,
        margin: {
          l: 0,
          r: 0,
          b: 25,
          t: 40,
        },
      });
  });
  run(() => {
    table && row && trackEvent(table, row);
  });
  let data = $derived(row ? row.getData() : null);
</script>

<div class="summary-plot">
  <Plot {data} transform={transformPlot} {layout} />
</div>

<style>
  /* on a phone, the buttons of Plotly would cover the title */
  @media (max-width: 575.98px) {
    .summary-plot :global(.modebar) {
      display: none;
    }
  }
</style>
