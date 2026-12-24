<script>
  import Select from "../ui/Select.svelte";
  import { run } from "svelte/legacy";

  /**
   * @typedef {Object} Props
   * @property {any} [columns]
   * @property {any} [chartConfig]
   * @property {boolean} [visible]
   */

  /** @type {Props} */
  let {
    columns = [],
    chartConfig = $bindable({ type: "scatter", x: null, y: null, color: null }),
    visible = $bindable(true),
  } = $props();

  const chartTypes = ["scatter", "line", "bar", "box", "whisker"];

  // Auto-select first two columns as x/y when columns change
  run(() => {
    if (columns && columns.length >= 2) {
      if (!chartConfig.x || !columns.includes(chartConfig.x)) {
        chartConfig.x = columns[0];
      }
      if (!chartConfig.y || !columns.includes(chartConfig.y)) {
        chartConfig.y = columns[1];
      }
    }
  });
</script>

<div class="d-flex flex-wrap gap-3 mb-3">
  <Select label="Type" options={chartTypes} bind:value={chartConfig.type} />
  <Select label="X" options={columns} bind:value={chartConfig.x} />
  <Select label="Y" options={columns} bind:value={chartConfig.y} />
  <Select
    label="Color"
    options={[{ value: null, label: "None" }, ...columns]}
    bind:value={chartConfig.color}
  />
</div>
