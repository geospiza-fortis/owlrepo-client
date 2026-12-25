<script>
  import Tabulator from "tabulator-tables";
  import "tabulator-tables/dist/css/tabulator_midnight.min.css";
  import "./datatable.css";

  /**
   * @typedef {Object} Props
   * @property {any} [table]
   * @property {any} data
   * @property {any} [options]
   */

  /** @type {Props} */
  let { table = $bindable(null), data, options = {} } = $props();

  let element = $state();

  $effect(() => {
    if (!element || !data) return;
    const created = new Tabulator(element, {
      data,
      layout: "fitDataFill",
      ...options,
    });
    table = created;
    return () => created.destroy();
  });
</script>

<!-- Tabulator watches the parent, and needs it to clean up. So this has its own,
  which is still there when the page is left. -->
<div>
  <div class="data-table" bind:this={element}></div>
</div>
