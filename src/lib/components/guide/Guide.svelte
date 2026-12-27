<script>
  import Button from "#lib/components/ui/Button.svelte";
  import { run } from "svelte/legacy";

  import { onMount } from "svelte";
  import { noteSearch } from "#lib/analytics.js";
  import PageSearch from "#lib/components/PageSearch.svelte";
  import { downloadJSON } from "#lib/download.js";
  import { formatPrice } from "#lib/utils.js";
  import { groupBy } from "lodash-es";
  import localforage from "localforage";
  import { createSearch, transform } from "#lib/guide.js";
  import Select from "#lib/components/ui/Select.svelte";
  import Slider from "#lib/components/ui/Slider.svelte";
  import FeedbackLink from "#lib/components/FeedbackLink.svelte";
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
  let search = $state("");
  // raw, since rows never change and tracking each of them takes time
  let price_data = $state.raw([]);
  let failed = $state(false);
  let loaded = $state(false);

  let age = $state(28);
  let threshold = $state(DEFAULT_THRESHOLD);
  let metric = $state("p50");
  // to go back to after "Show all"
  let lastThreshold = $state(DEFAULT_THRESHOLD);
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
  // a search also looks at the hidden prices
  let find = $derived(createSearch(price_data));
  let searching = $derived(!!search.trim());
  let filtered_price_data = $derived(
    searching ? find(search) : user_filtered_price_data,
  );
  let count = $derived.by(() => {
    const shown = filtered_price_data.length;
    const total = price_data.length;
    if (searching)
      return `${shown || "No"} ${shown === 1 ? "match" : "matches"} in ${total} items`;
    return shown < total
      ? `${shown} shown · ${total - shown} hidden`
      : `All ${total} items`;
  });
  $effect(() => {
    if (loaded) noteSearch(search, filtered_price_data.length);
  });
  let grouped_price_data = $derived(
    groupBy(filtered_price_data, (v) => v.percent),
  );

  function toggleAll() {
    if (threshold) lastThreshold = threshold;
    threshold = threshold ? 0 : lastThreshold;
  }

  function clearSearch() {
    search = "";
    document.getElementById("search-box").focus();
  }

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
  <PageSearch label="Search items" id="search-box" bind:value={search} />
  <span role="status">{loaded ? count : ""}</span>
  <div class="details">
    {#if searching && loaded && !filtered_price_data.length}
      <Button click="clear_search" onclick={clearSearch}
        >Clear the search</Button
      >
      <FeedbackLink
        kind="missing"
        message={`I could not find "${search.trim()}".`}
        >Missing an item?</FeedbackLink
      >
    {:else}
      {threshold && !searching ? `${formatPrice(threshold)} filter · ` : ""}
      {metric_names[metric]} · <i>italics</i>: over {age} days old
    {/if}
  </div>
  <div class="buttons">
    {#if !searching}
      <Button click={threshold ? "show_all" : "use_filter"} onclick={toggleAll}>
        {threshold ? "Show all" : `Use ${formatPrice(lastThreshold)} filter`}
      </Button>
    {/if}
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
    label="Italics for prices over {age} days old"
    setting="home_age"
    min={3}
    max={28}
    bind:value={age}
  />
  <Slider
    label={threshold
      ? `Hide prices up to ${formatPrice(threshold)}, but always show ores and et cetera`
      : "Hide prices: off"}
    setting="home_price"
    min={0}
    max={1000000}
    step={50000}
    bind:value={threshold}
  />
  <Select
    label="Price summary"
    setting="home_metric"
    options={metric_options}
    bind:value={metric}
  />
</div>

{#if failed}
  <LoadError what="The prices" />
{:else}
  <div class:loading={!loaded} data-loading={loaded ? undefined : true}>
    <PriceGrid groups={grouped_price_data} {metric} {age} {searching} />
  </div>
{/if}

<style>
  /* the search has a fixed width, so that it stays in its place */
  .controls {
    display: grid;
    grid-template-columns: 360px auto 1fr auto;
    align-items: center;
    gap: 0.25rem 0.75rem;
    margin-bottom: 0.75rem;
  }

  .details {
    color: var(--owl-quiet-text);
  }

  .buttons {
    display: flex;
    gap: 0.5rem;
  }

  #guide-settings {
    max-width: 34rem;
    margin: 0 0 0.75rem auto;
    padding: 0.75rem 1rem;
    border: 1px solid var(--owl-quiet-line);
    border-radius: var(--bs-border-radius);
  }

  /* below the xl breakpoint of bootstrap, the details have their own line */
  @media (max-width: 1199.98px) {
    .controls {
      grid-template-columns: 280px 1fr auto;
    }

    .details {
      grid-column: 1 / -1;
      order: 1;
    }
  }

  /* the search is in the bar of a phone */
  @media (max-width: 767.98px) {
    .controls {
      grid-template-columns: 1fr auto;
      gap: 0;
      margin-bottom: 0.25rem;
      font-size: 0.875rem;
    }

    .buttons {
      gap: 0.25rem;
    }

    .controls :global(.btn) {
      --bs-btn-padding-x: 0.5rem;
      --bs-btn-font-size: 0.875rem;
    }
  }

  /* the footer stays below the screen until the prices are there */
  .loading {
    min-height: 100vh;
  }
</style>
