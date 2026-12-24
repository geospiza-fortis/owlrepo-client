<script>
  import { run } from "svelte/legacy";

  import DataTable from "#lib/components/ui/DataTable.svelte";
  import SearchBox from "../SearchBox.svelte";
  import LoadError from "#lib/components/LoadError.svelte";
  import Loading from "#lib/components/ui/Loading.svelte";
  import Settings from "./Settings.svelte";
  import Plot from "./Plot.svelte";

  import { columns } from "./columns.js";

  let table = $state(null);

  let { itemData, last_modified, failed = false } = $props();

  /** @type {{ paginationSize?: number }} */
  let settings = $state({});
  const initialSort = [{ column: "search_item_timestamp", dir: "desc" }];

  let selectedRow = $state();
  run(() => {
    table && !selectedRow && (selectedRow = table.getRows("active")[0]);
  });

  // the other values are behind a button in each row
  const phone = {
    search_item: undefined,
    search_item_timestamp: 96,
    p50: 68,
  };

  let timeout;
  function debounce(func) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(), 500);
  }

  let options = $derived({
    placeholder: "No items match your search",
    clipboard: "copy",
    clipboardCopyStyled: false,
    tooltipsHeader: true,
    pagination: "local",
    initialSort: initialSort,
    dataLoading: (_) =>
      debounce(() => {
        selectedRow = null;
      }),
    rowClick: (_, row) => (selectedRow = row),
    columns: columns,
    // rows that were never shown have no cells to color when they are copied
    rowFormatterClipboard: false,
    rowFormatter: (row) => {
      // http://tabulator.info/docs/4.0/format
      const weeks = row.getData().days_since_update / 7;
      const age = [6, 4, 2].find((n) => weeks > n);
      if (age) {
        row
          .getElement()
          .querySelector('[tabulator-field="search_item_timestamp"]')
          .classList.add(`age-${age}`);
      }
    },
  });
</script>

{#if failed}
  <LoadError what="The prices" />
{:else}
  <Plot {table} row={selectedRow} />
{/if}

{#if !itemData && !failed}
  <Loading what="the prices" />
{/if}
<!-- a phone shows the search in the bar at the top right away -->
<div class="controls" class:waiting={!itemData}>
  <SearchBox
    itemData={itemData ?? []}
    {table}
    keys={["search_item"]}
    {initialSort}
    phoneLabel="Filter this table"
  />
  <Settings bind:settings />
  <span class="legend">
    Older than
    <span class="age-2">2 weeks</span>
    <span class="age-4">4 weeks</span>
    <span class="age-6">6 weeks</span>
  </span>
</div>

{#if itemData}
  <DataTable
    bind:table
    data={itemData}
    {options}
    {phone}
    pageSize={settings.paginationSize}
  />

  {#if last_modified}
    <p class="text-end"><i>Last updated {last_modified}</i></p>
  {/if}
{/if}

<style>
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.75rem;
    margin-bottom: 0.5rem;
  }
  .waiting {
    visibility: hidden;
    height: 0;
    margin: 0;
  }
  .legend {
    margin-left: auto;
  }
</style>
