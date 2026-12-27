<script>
  import Button from "#lib/components/ui/Button.svelte";
  import { run } from "svelte/legacy";

  import { onMount } from "svelte";
  import { downloadJSON } from "#lib/download.js";
  import { formatPrice } from "#lib/utils.js";
  import { groupBy } from "lodash-es";
  import localforage from "localforage";
  import { CATEGORIES, transform } from "#lib/guide.js";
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

  // for the links to the cards on a phone
  const SHORT = { coins: "Coins", etc: "Etc", ores: "Ores", mastery: "Books" };

  const DEFAULT_THRESHOLD = 500000;
  const PAGE_URL = "/api/v2/pages/home";

  let settingsOpen = $state(false);
  let searchBox = $state();
  let search = $state("");
  // raw, since rows never change and tracking each of them takes time
  let price_data = $state.raw([]);
  let filtered_price_data = $state.raw([]);
  let failed = $state(false);
  let loaded = $state(false);

  let age = $state(28);
  let threshold = $state(DEFAULT_THRESHOLD);
  let metric = $state("p50");
  // the filter to go back to after "Show all"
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
  let hidden = $derived(price_data.length - user_filtered_price_data.length);
  let grouped_price_data = $derived(
    groupBy(filtered_price_data, (v) => v.percent),
  );

  function toggleAll() {
    if (threshold) lastThreshold = threshold;
    threshold = threshold ? 0 : lastThreshold;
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
  <SearchBox
    bind:this={searchBox}
    bind:value={search}
    data={price_data}
    shown={user_filtered_price_data}
    bind:result={filtered_price_data}
    {loaded}
  />
  <span class="summary">
    {#if search.trim()}
      in all prices
    {:else if threshold}
      {loaded ? hidden : ""} under {formatPrice(threshold)} hidden
    {:else}
      none hidden
    {/if}
  </span>
  <span class="summary legend">
    {metric_names[metric]}, <i>grey</i>: over {age} days old
  </span>
  <div class="buttons">
    <Button
      click={threshold ? "show_all" : "hide_cheap"}
      disabled={!!search.trim()}
      onclick={toggleAll}
    >
      {threshold ? "Show all" : `Hide under ${formatPrice(lastThreshold)}`}
    </Button>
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

{#if !search.trim()}
  <nav class="jump" aria-label="Cards" data-area="jump">
    {#each CATEGORIES.filter((key) => !loaded || key in grouped_price_data) as key (key)}
      <a href="#card-{key}" data-click={key}>{SHORT[key] ?? `${key}%`}</a>
    {/each}
  </nav>
{/if}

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

  .buttons {
    display: flex;
    flex: none;
    gap: 0.5rem;
    margin-left: auto;
  }

  .jump {
    display: none;
  }

  /* below the lg breakpoint of bootstrap, there is no space for it in the row */
  @media (max-width: 991.98px) {
    .controls {
      flex-wrap: wrap;
    }

    .legend {
      flex-basis: 100%;
      order: 1;
    }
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
      column-gap: 0.5rem;
      margin-bottom: 0.25rem;
    }

    .buttons {
      grid-area: 1 / 2 / span 2;
      gap: 0.25rem;
    }

    .legend {
      grid-column: span 2;
    }

    .jump {
      display: flex;
      justify-content: space-between;
      margin-bottom: 0.25rem;
      overflow-x: auto;
    }

    .jump > a {
      padding: 0.625rem 0.125rem;
      font-size: 0.875rem;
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
