<script>
  import { CHART_TYPES } from "./share.js";
  import Select from "../ui/Select.svelte";

  /**
   * @typedef {Object} Props
   * @property {any} [columns]
   * @property {any} [chartConfig]
   */

  /** @type {Props} */
  let {
    columns = [],
    chartConfig = $bindable({ type: "scatter", x: null, y: null, color: null }),
  } = $props();
</script>

<div class="d-flex flex-wrap gap-3 mb-3">
  <Select label="Type" options={CHART_TYPES} bind:value={chartConfig.type} />
  <Select label="X" options={columns} bind:value={chartConfig.x} />
  {#if chartConfig.type !== "histogram"}
    <Select label="Y" options={columns} bind:value={chartConfig.y} />
  {/if}
  <Select
    label="Color"
    options={[{ value: null, label: "None" }, ...columns]}
    bind:value={chartConfig.color}
  />
</div>
