<script>
  import Button from "#lib/components/ui/Button.svelte";
  import { run } from "svelte/legacy";

  import { onMount } from "svelte";
  import { downloadJSON } from "#lib/download.js";
  import { formatPrice } from "#lib/utils.js";
  import { groupBy } from "lodash-es";
  import localforage from "localforage";
  import { transform } from "#lib/guide.js";
  import Loading from "#lib/components/ui/Loading.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import Slider from "#lib/components/ui/Slider.svelte";
  import SearchBox from "./SearchBox.svelte";
  import LoadError from "#lib/components/LoadError.svelte";
  import Preload from "#lib/components/Preload.svelte";
  import PriceGrid from "./PriceGrid.svelte";

  const metric_names = {
    p25: "25th percentile",
    p50: "median",
    p75: "75th percentile",
    mean: "average",
  };
  const metric_options = Object.entries(metric_names).map(([value, label]) => ({
    value,
    label,
  }));

  const DEFAULT_THRESHOLD = 500000;
  const PAGE_URL = "/api/v2/pages/home";

  let settingsOpen = $state(false);
  let searchBox = $state();
  // raw, since rows never change and tracking each of them takes time
  let price_data = $state.raw([]);
  let filtered_price_data = $state.raw([]);
  let failed = $state(false);
  let loaded = $state(false);

  let age = $state(28);
  let threshold = $state(DEFAULT_THRESHOLD);
  let metric = $state("p50");
  // do not overwrite the saved settings before they are loaded
  let settingsLoaded = $state(false);

  run(() => {
    settingsLoaded && age && localforage.setItem("guide-age", age);
  });
  run(() => {
    settingsLoaded && localforage.setItem("guide-threshold", threshold);
  });
  run(() => {
    settingsLoaded && metric && localforage.setItem("guide-metric", metric);
  });
  let user_filtered_price_data = $derived(
    price_data.filter(
      (x) => x[metric] > threshold || ["etc", "ores"].includes(x.percent),
    ),
  );
  let grouped_price_data = $derived(
    groupBy(filtered_price_data, (v) => v.percent),
  );

  async function loadSettings() {
    age = (await localforage.getItem("guide-age")) || 28;
    threshold =
      (await localforage.getItem("guide-threshold")) ?? DEFAULT_THRESHOLD;
    metric = (await localforage.getItem("guide-metric")) || "p50";
    settingsLoaded = true;
    // TODO: I wish I had some documentation on the schema of these...
  }

  onMount(async () => {
    const settings = loadSettings();
    try {
      const { index, category } = await downloadJSON(PAGE_URL);
      // otherwise the prices are shown twice, and move when the filter changes
      await settings.catch(console.error);
      price_data = transform(index, category);
      loaded = true;
    } catch (err) {
      console.error(err);
      failed = true;
    }
  });
</script>

<Preload href={PAGE_URL} />

<div class="controls">
  <SearchBox
    bind:this={searchBox}
    data={user_filtered_price_data}
    bind:result={filtered_price_data}
    {loaded}
  />
  <!-- "Et cetera" and "Ores" always show all prices -->
  <span class="summary">
    {threshold ? `scrolls over ${formatPrice(threshold)}` : "all scrolls"},
    {metric_names[metric]}<span class="d-none d-lg-inline"
      >, grey after {age} days</span
    >
  </span>
  <div class="button">
    <!-- the analytics keep the old name -->
    <Button
      click="filters"
      expanded={settingsOpen}
      controls="guide-settings"
      onclick={() => (settingsOpen = !settingsOpen)}>Settings</Button
    >
  </div>
</div>

<div id="guide-settings" hidden={!settingsOpen}>
  <Slider
    label="grey out prices greater than {age} days"
    setting="home_age"
    min={3}
    max={28}
    bind:value={age}
  />
  <Slider
    label="filtering prices less than {formatPrice(threshold)}"
    setting="home_price"
    min={0}
    max={1000000}
    step={50000}
    bind:value={threshold}
  />
  <Select
    label="price summary"
    setting="home_metric"
    options={metric_options}
    bind:value={metric}
  />
</div>

{#if price_data.length && !filtered_price_data.length}
  <p>
    No items match your search.
    <Button click="clear_search" onclick={() => searchBox.clear()}
      >Clear the search</Button
    >
  </p>
{/if}

{#if failed}
  <LoadError what="The prices" />
{:else if grouped_price_data}
  <div
    class="guide-container"
    class:loading={!loaded}
    data-loading={loaded ? undefined : true}
  >
    <PriceGrid groups={grouped_price_data} {metric} {age} />
  </div>
{:else}
  <Loading what="the prices" />
{/if}

<style>
  .controls {
    display: flex;
    align-items: center;
    gap: 0 0.75rem;
    margin-bottom: 0.75rem;
  }

  .summary {
    flex: none;
    color: var(--owl-quiet-text);
  }

  .button {
    margin-left: auto;
  }

  #guide-settings {
    max-width: 34rem;
    margin: 0 0 0.75rem auto;
    padding: 0.75rem 1rem;
    border: 1px solid var(--owl-quiet-line);
    border-radius: var(--bs-border-radius);
  }

  /* below the sm breakpoint of bootstrap, the summary is below the number */
  @media (max-width: 575.98px) {
    .controls {
      display: grid;
      grid-template-columns: 1fr auto;
    }

    .button {
      grid-area: 1 / 2 / span 2;
    }
  }

  /* https://stackoverflow.com/a/24895631 */
  .guide-container {
    width: 100vw;
    position: relative;
    left: calc(-50vw + 50%);
  }

  /* the footer stays below the screen until the prices are there */
  .loading {
    min-height: 100vh;
  }
</style>
