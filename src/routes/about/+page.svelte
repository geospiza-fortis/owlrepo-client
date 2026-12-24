<script>
  import FrontMatter from "#lib/docs/FrontMatter.svx";
  import PriceQuantityCharts from "#lib/components/PriceQuantityCharts.svelte";
  import IndexDescription from "#lib/docs/IndexDescription.svx";
  import References from "#lib/docs/References.svx";
  import LoadError from "#lib/components/LoadError.svelte";
  import { downloadJSON } from "#lib/download.js";
  import Seo from "#lib/components/Seo.svelte";
  import { Stretch } from "svelte-loading-spinners";
  import { onMount } from "svelte";

  let random_listing = $state();
  let failed = $state(false);

  onMount(async () => {
    try {
      random_listing = await downloadJSON("/api/v2/query/random_listing");
    } catch (err) {
      console.error(err);
      failed = true;
    }
  });
</script>

<Seo
  title="OwlRepo | About"
  description="Learn about OwlRepo, a community-driven price tracking tool for MapleLegends. See how owl search data is collected and visualized."
/>

<h1>About</h1>

<FrontMatter />

<p>
  The repository history allows us to inspect the price and volume of items sold
  by merchants in the Free Market. Click on one of the items in the items table
  or visit the
  <a href="/charts">charting page</a>
  to see more plots like this.
</p>

{#if random_listing}
  <PriceQuantityCharts
    data={random_listing}
    search_item_name={random_listing[0].search_item}
  />
{:else if failed}
  <LoadError what="The example" />
{:else}
  <div style="text-align: center;">
    <Stretch size="60" color="#FF3E00" unit="px" />
  </div>
{/if}

<IndexDescription />

<References />
