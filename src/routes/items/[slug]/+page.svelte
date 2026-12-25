<script>
  import AskForUpload from "#lib/components/AskForUpload.svelte";
  import PriceQuantityCharts from "#lib/components/PriceQuantityCharts.svelte";
  import { latestSearch } from "#lib/prices.js";
  import { formatPercent, formatPrice } from "#lib/utils.js";
  import Table from "#lib/components/ui/Table.svelte";
  import Seo from "#lib/components/Seo.svelte";

  let { data } = $props();

  let latest = $derived(latestSearch(data.listings, data.searchItemName));

  // columns that do not fit on a phone
  const WIDE = "d-none d-md-table-cell";

  function formatDate(ts) {
    return ts ? ts.slice(0, 10) : "";
  }
</script>

<Seo
  title="OwlRepo | {data.searchItemName}"
  description="Price history for {data.searchItemName} on MapleLegends. {data
    .listings.length} recorded owl searches."
/>

<nav aria-label="breadcrumb" class="mt-3">
  <ol class="breadcrumb mb-0">
    <li class="breadcrumb-item"><a href="/items">Items</a></li>
    <li class="breadcrumb-item active" aria-current="page">
      {data.searchItemName}
    </li>
  </ol>
</nav>

<h1>{data.searchItemName}</h1>

<AskForUpload timestamp={latest.search_item_timestamp} />

<PriceQuantityCharts
  data={data.listings}
  search_item_name={data.searchItemName}
  showTitle={false}
/>

<div class="mt-3">
  <Table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Results</th>
        <th class={WIDE}>Bundle</th>
        <th class={WIDE}>Outliers</th>
        <th class={WIDE} title="The share of search results that were read"
          >Valid</th
        >
        <th class="text-end {WIDE}">average</th>
        <th class="text-end {WIDE}">std</th>
        <th class="text-end {WIDE}">min</th>
        <th class="text-end">p25</th>
        <th class="text-end">median</th>
        <th class="text-end">p75</th>
        <th class="text-end {WIDE}">max</th>
        <th>Listing</th>
      </tr>
    </thead>
    <tbody>
      {#each data.listings as row}
        <tr>
          <td class="text-nowrap">{formatDate(row.search_item_timestamp)}</td>
          <td>{row.search_results}</td>
          <td class={WIDE}>{row.sum_bundle}</td>
          <td class={WIDE}>{row.num_outlier}</td>
          <td class={WIDE}>{formatPercent(row.percent_complete)}</td>
          <td class="text-end {WIDE}">{formatPrice(row.mean)}</td>
          <td class="text-end {WIDE}">{formatPrice(row.std)}</td>
          <td class="text-end {WIDE}">{formatPrice(row.p0)}</td>
          <td class="text-end">{formatPrice(row.p25)}</td>
          <td class="text-end">{formatPrice(row.p50)}</td>
          <td class="text-end">{formatPrice(row.p75)}</td>
          <td class="text-end {WIDE}">{formatPrice(row.p100)}</td>
          <td><a href="/listing/{row.task_id}">view</a></td>
        </tr>
      {/each}
    </tbody>
  </Table>
</div>
