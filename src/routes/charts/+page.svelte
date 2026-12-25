<script>
  import { trackItem } from "#lib/analytics.js";
  import DataTable from "#lib/components/ui/DataTable.svelte";
  import Slider from "#lib/components/ui/Slider.svelte";
  import SearchBox from "#lib/components/SearchBox.svelte";
  import PriceQuantityCharts from "#lib/components/PriceQuantityCharts.svelte";
  import LoadError from "#lib/components/LoadError.svelte";
  import Preload from "#lib/components/Preload.svelte";
  import { downloadJSON } from "#lib/download.js";
  import { CORE_SCROLLS } from "#lib/scrolls.js";
  import { toSlug } from "#lib/slug.js";
  import Seo from "#lib/components/Seo.svelte";
  import { onMount } from "svelte";
  import { chunk } from "lodash-es";
  import moment from "moment";

  const PAGE_URL = "/api/v2/pages/charts";

  // the history of the core scrolls
  let history = $state.raw([]);
  let itemData = $state.raw([]);
  let failed = $state(false);

  onMount(async () => {
    try {
      const data = await downloadJSON(PAGE_URL);
      history = data.history;
      itemData = data.items;
      selected = { name: selected.name, history };
    } catch (err) {
      console.error(err);
      failed = true;
    }
  });

  let table = $state(null);

  // the item in the chart below the table
  let selected = $state.raw({
    name: "Scroll for Gloves for ATT 60%",
    history: [],
  });
  let latest;
  let selectError = $state(false);

  async function select(name) {
    latest = name;
    selectError = false;
    try {
      let rows = history;
      if (!CORE_SCROLLS.includes(name)) {
        rows = await downloadJSON(`/api/v2/items/${toSlug(name)}/history`);
      }
      // ignore this if another item was chosen in the meantime
      if (latest === name) selected = { name, history: rows };
    } catch (err) {
      console.error(err);
      if (latest === name) selectError = true;
    }
  }

  let initialSort = [{ column: "num_owls", dir: "desc" }];

  const options = {
    pagination: "local",
    paginationSize: 5,
    rowClick: (e, row) => {
      const name = row.getData().search_item;
      trackItem("chart_table", name);
      return select(name);
    },
    initialSort: initialSort,
    columns: [
      {
        title: "Item",
        field: "search_item",
      },
      {
        title: "Uploads",
        field: "num_owls",
        // the table starts empty, so the type cannot be detected
        sorter: "number",
      },
    ],
  };

  let max_months = moment().diff(moment("2020-04-01"), "months");
  let months = $state(6);
  let chunked_scrolls = $derived(chunk(CORE_SCROLLS, 3));
  let range = $derived(28 * months);
  let core_layout = $derived({
    xaxis: {
      range: [
        moment().utc().subtract(range, "days").format(),
        moment().utc().format(),
      ],
      type: "date",
    },
  });
</script>

<Seo
  title="OwlRepo | Charts"
  description="Interactive price and quantity charts for MapleLegends items. Visualize market trends over time."
/>

<Preload href={PAGE_URL} />

<h1>Charts</h1>

<h2>Core scrolls</h2>

<p>
  Plots of scrolls that are indicative of the market. Observations are generally
  collected weekly.
</p>

<Slider
  label="Showing {months} months of history"
  setting="chart_months"
  min={1}
  max={max_months}
  bind:value={months}
/>

{#if failed}
  <LoadError what="The prices" />
{/if}

<div
  class="chart-container"
  data-loading={history.length || failed ? undefined : true}
>
  {#each chunked_scrolls as row}
    <div class="row">
      {#each row as col}
        <div class="col-md">
          <PriceQuantityCharts
            data={history}
            search_item_name={col}
            layout={core_layout}
          />
        </div>
      {/each}
    </div>
  {/each}
</div>

<h2>Search against all scrolls</h2>

<div class="mb-2">
  <SearchBox {itemData} {table} keys={["search_item"]} {initialSort} />
</div>
<DataTable bind:table data={itemData} {options} />

{#if selectError}
  <LoadError what="The history of this item" />
{/if}
<PriceQuantityCharts data={selected.history} search_item_name={selected.name} />

<style>
  /* https://stackoverflow.com/a/24895631 */
  .chart-container {
    width: 100vw;
    position: relative;
    left: calc(-50vw + 50%);
    padding: 0 2rem;
  }
</style>
