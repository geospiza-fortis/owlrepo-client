<script>
  import CloseButton from "#lib/components/ui/CloseButton.svelte";
  import Fold from "#lib/components/ui/Fold.svelte";
  import { run } from "svelte/legacy";

  import { onMount } from "svelte";
  import { downloadJSON } from "#lib/download.js";
  import { formatPrice } from "#lib/utils.js";
  import { groupBy, random } from "lodash-es";
  import localforage from "localforage";
  import { transform } from "#lib/guide.js";
  import Loading from "#lib/components/ui/Loading.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import Slider from "#lib/components/ui/Slider.svelte";
  import SearchBox from "./SearchBox.svelte";
  import LoadError from "#lib/components/LoadError.svelte";
  import Preload from "#lib/components/Preload.svelte";
  import PriceGrid from "./PriceGrid.svelte";
  import Changelog from "./Changelog.svelte";
  import moment from "moment";
  import FrontMatter from "#lib/docs/FrontMatter.svx";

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

  let showAlert = $state(true);
  // small screens fold these away, larger ones always show them
  let filtersOpen = $state(false);
  let aboutOpen = $state(false);

  /**
   * @typedef {Object} Props
   * @property {boolean} [home]
   */

  /** @type {Props} */
  let { home = false } = $props();
  // raw, since rows never change and tracking each of them takes time
  let price_data = $state.raw([]);
  let filtered_price_data = $state.raw([]);
  let uploads = $state([]);
  let uploadsLoaded = $state(false);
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

  // data for the alert
  let week_old = $derived(price_data.filter((x) => x.days_since_update > 7));
  let random_item = $derived(week_old[random(0, week_old.length)]);

  let prompt_upload = $derived(
    uploads.length == 0 ||
      moment().diff(moment(uploads[uploads.length - 1].timestamp), "hours") >=
        16,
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
    uploads = (await localforage.getItem("personal-uploads")) || [];
    uploadsLoaded = true;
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

{#if !failed && !loaded && (!uploadsLoaded || prompt_upload)}
  <!-- keeps the space free for the message below -->
  <div class="alert alert-info placeholder-alert" aria-hidden="true">
    Want to help out? Search for <i>Dark Scroll for Shield for STR 30%</i> (350 days
    old) and make an upload today!
  </div>
{:else if random_item && prompt_upload && showAlert}
  <div class="alert alert-info alert-dismissible" role="alert">
    {#if uploads.length == 0}
      Want to help out?
    {:else}
      Thank you for the {uploads.length} owl contribution{#if uploads.length > 1}s{/if}.
    {/if}
    Search for <i>{random_item.search_item}</i>
    ({random_item.days_since_update} days old) and
    <a href="/upload">make an upload</a> today!
    <CloseButton onclick={() => (showAlert = false)} />
  </div>
{/if}

{#snippet fold(open, toggle, controls, click, text)}
  <div class="d-md-none">
    <Fold {open} {controls} {click} onclick={toggle}>{text}</Fold>
  </div>
{/snippet}

<div class="container">
  <p class="intro d-md-none">
    Prices from Owl of Minerva searches in MapleLegends.
  </p>
  <div class="row">
    <div class="col-md about">
      {@render fold(
        aboutOpen,
        () => (aboutOpen = !aboutOpen),
        "guide-about guide-changelog",
        "about_site",
        "About this site",
      )}
      <div id="guide-about" class="foldable" class:open={aboutOpen}>
        {#if home}
          <FrontMatter />
        {/if}
        <p>
          Only scrolls worth more than {formatPrice(threshold)} mesos ({metric_names[
            metric
          ]}). Prices more than {age} days old are greyed out. See the
          <a href="/items">items page</a> for all items in the repository.
        </p>
      </div>
    </div>
    <div class="col-md controls">
      <div class="filters">
        {@render fold(
          filtersOpen,
          () => (filtersOpen = !filtersOpen),
          "guide-filters",
          "filters",
          `Filters: over ${formatPrice(threshold)}, ${metric_names[metric]}, grey after ${age} days`,
        )}
        <div id="guide-filters" class="foldable" class:open={filtersOpen}>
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
      </div>
      {#if price_data}
        <div class="search">
          <SearchBox
            data={user_filtered_price_data}
            bind:result={filtered_price_data}
            {loaded}
          />
        </div>
      {/if}
    </div>
  </div>
</div>

<div id="guide-changelog" class="foldable" class:open={aboutOpen}>
  <Changelog />
</div>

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
  .search {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-top: 0.5rem;
  }

  /* below the md breakpoint of bootstrap */
  @media (max-width: 767.98px) {
    .intro {
      margin-bottom: 0.5rem;
    }

    .foldable:not(.open) {
      display: none;
    }

    /* search, filters, about */
    .about {
      order: 1;
    }

    .controls {
      display: flex;
      flex-direction: column;
    }

    .search {
      order: -1;
      margin-top: 0;
    }

    #guide-changelog {
      padding: 0 0.75rem;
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

  .placeholder-alert {
    padding-right: 3rem;
    visibility: hidden;
  }
</style>
