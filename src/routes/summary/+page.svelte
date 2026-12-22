<script>
  import { lastModified } from "$lib/utils.js";
  import ActivityHeatmap from "$lib/components/ActivityHeatmap.svelte";
  import PriceSummary from "$lib/components/PriceSummary/View.svelte";
  import { transform as transformPriceSummary } from "$lib/components/PriceSummary/columns.js";
  import LoadError from "$lib/components/LoadError.svelte";
  import { download, downloadJSON } from "$lib/download.js";
  import Preload from "$lib/components/Preload.svelte";
  import Seo from "$lib/components/Seo.svelte";
  import { Stretch } from "svelte-loading-spinners";
  import { onMount } from "svelte";

  const PAGE_URL = "/api/v2/pages/summary";

  const BG_RED = "#ffaebf";
  const BG_ORANGE = "#ffc6ae";
  const BG_YELLOW = "#ffefae";

  let heatmap = $state();
  let price_summary = $state();
  let last_modified = $state();
  let failed = $state({ prices: false, heatmap: false });

  onMount(async () => {
    await Promise.all([
      download(PAGE_URL)
        .then(({ data, response }) => {
          last_modified = lastModified(response);
          price_summary = transformPriceSummary(data);
        })
        .catch((err) => {
          console.error(err);
          failed.prices = true;
        }),
      downloadJSON("/api/v2/query/heatmap")
        .then((data) => (heatmap = data))
        .catch((err) => {
          console.error(err);
          failed.heatmap = true;
        }),
    ]);
  });
</script>

<Seo
  title="OwlRepo | Summary"
  description="Summary of recent owl search results on MapleLegends. Browse the latest prices for all tracked items."
/>

<Preload href={PAGE_URL} />

<h1>Summary</h1>

<p>
  The most recent <a href="/upload">upload</a> for each item is summarized here. Click
  on the item name to see its history and plots. Click on a row to update the box
  plot above the table.
</p>

{#if failed.prices}
  <LoadError what="The prices" />
{:else}
  <PriceSummary itemData={price_summary} {last_modified} />
{/if}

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
{:else if failed.heatmap}
  <LoadError what="The upload activity" />
{:else}
  <div style="text-align: center;">
    <Stretch size="60" color="#FF3E00" unit="px" />
  </div>
{/if}
<br />
