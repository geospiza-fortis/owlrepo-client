<script>
  import { lastModified } from "$lib/utils.js";
  import ActivityHeatmap from "$lib/components/ActivityHeatmap.svelte";
  import PriceSummary from "$lib/components/PriceSummary/View.svelte";
  import { transform as transformPriceSummary } from "$lib/components/PriceSummary/columns.js";
  import Seo from "$lib/components/Seo.svelte";
  import { Stretch } from "svelte-loading-spinners";
  import { onMount } from "svelte";

  const BG_RED = "#ffaebf";
  const BG_ORANGE = "#ffc6ae";
  const BG_YELLOW = "#ffefae";

  let heatmap = $state();
  let price_summary = $state();
  let last_modified = $state();
  let random_listing = $state();

  onMount(async () => {
    const fetchData = async (url) => (await fetch(url)).json();

    await Promise.all([
      fetch("/api/v2/query/search_item_index").then(async (resp) => {
        last_modified = lastModified(resp);
        price_summary = transformPriceSummary(await resp.json());
      }),
      fetchData("/api/v2/query/random_listing").then(
        (data) => (random_listing = data),
      ),
      fetchData("/api/v2/query/heatmap").then((data) => (heatmap = data)),
    ]);
  });
</script>

<Seo
  title="OwlRepo | Summary"
  description="Summary of recent owl search results on MapleLegends. Browse the latest prices for all tracked items."
/>

<h1>Summary</h1>

<p>
  The most recent <a href="/upload">upload</a> for each item is summarized here. Click
  on the item name to see its history and plots. Click on a row to update the box
  plot above the table.
</p>

<PriceSummary itemData={price_summary} {last_modified} />

<p>
  If you find this site useful, the best way to help is to
  <a href="/upload">upload owl searches.</a>
  Items marked in
  <span style="padding:0 3px; color: #333; background: {BG_YELLOW}">
    yellow
  </span>,
  <span style="padding:0 3px; color: #333; background: {BG_ORANGE}">
    orange
  </span>, or
  <span style="padding:0 3px; color: #333; background: {BG_RED}">red</span>
  are likely worth uploading. Look at the
  <a href="/recommendation">recommendations</a>
  for a list of outdated items ranked by value.
</p>

<h3>Upload Activity</h3>
{#if heatmap}
  <ActivityHeatmap data={heatmap} max_range={14} />
{:else}
  <div style="text-align: center;">
    <Stretch size="60" color="#FF3E00" unit="px" />
  </div>
{/if}
<br />
