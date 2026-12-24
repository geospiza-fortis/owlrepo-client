<script>
  import { lastModified } from "#lib/utils.js";
  import { run } from "svelte/legacy";

  import { sortBy } from "lodash-es";
  import { onMount } from "svelte";
  import Recommendations from "./Rec.svelte";
  import LoadError from "#lib/components/LoadError.svelte";
  import { download } from "#lib/download.js";
  import { daysSinceUpdate } from "#lib/age.js";
  import { isNamed } from "#lib/missing.js";
  import Seo from "#lib/components/Seo.svelte";
  import { Stretch } from "svelte-loading-spinners";
  import localforage from "localforage";

  function sortData(data, threshold_search, threshold_price) {
    // Sort and concat the two fields. Somewhat of an inefficient solution.
    let a = data.filter(
      (obj) =>
        obj.search_results > threshold_search && obj.p25 > threshold_price,
    );
    let b = data.filter((obj) => !a.includes(obj));
    return sortBy(a, [(obj) => -obj.p25]).concat(
      sortBy(b, [(obj) => -obj.search_results]),
    );
  }

  let threshold_age = $state(28);
  let threshold_price = $state(350000);
  let threshold_search = $state(8);
  // do not overwrite the saved settings before they are loaded
  let settingsLoaded = $state(false);

  let last_modified = $state();
  let failed = $state(false);
  let scrolls_predict = $state([]);
  let search_item_index = $state([]);

  const LIMITS = {
    "rec-age": { min: 0, max: 28, step: 1 },
    "rec-search": { min: 1, max: 20, step: 1 },
    "rec-price": { min: 10000, max: 1000000, step: 10000 },
  };
  // a number field is empty or out of range while someone types
  const isValid = (key, value) =>
    typeof value === "number" &&
    value >= LIMITS[key].min &&
    value <= LIMITS[key].max;
  // the value that the slider shows, which is used everywhere
  function toStep(key, value) {
    const { min, max, step } = LIMITS[key];
    const rounded = min + Math.round((value - min) / step) * step;
    return Math.min(max, Math.max(min, rounded));
  }
  // for a number field after leaving it
  const rounded = (key, value) =>
    isValid(key, value) ? toStep(key, value) : value;
  function save(key, value) {
    if (settingsLoaded && isValid(key, value))
      localforage.setItem(key, toStep(key, value));
  }
  async function load(key, fallback) {
    const value = await localforage.getItem(key);
    return typeof value === "number" ? toStep(key, value) : fallback;
  }
  let age = $derived(toStep("rec-age", threshold_age));
  let price = $derived(toStep("rec-price", threshold_price));
  let search = $derived(toStep("rec-search", threshold_search));

  run(() => save("rec-age", threshold_age));
  run(() => save("rec-price", threshold_price));
  run(() => save("rec-search", threshold_search));

  let predData = $derived(sortData(scrolls_predict, search, price));
  let data = $derived(sortData(search_item_index, search, price));

  onMount(async () => {
    threshold_age = await load("rec-age", threshold_age);
    threshold_price = await load("rec-price", threshold_price);
    threshold_search = await load("rec-search", threshold_search);
    settingsLoaded = true;

    const getData = async (route) => {
      let { data, response } = await download(route);
      last_modified = lastModified(response);
      return data.map((obj) => ({
        ...obj,
        days_since_update: daysSinceUpdate(obj.search_item_timestamp),
      }));
    };
    try {
      scrolls_predict = await getData("/api/v2/query/scrolls_predict");

      // convert front page data for this page
      search_item_index = (await getData("/api/v2/query/search_item_index"))
        .filter(isNamed)
        .map((obj) => ({ ...obj, name: obj.search_item }));
    } catch (err) {
      console.error(err);
      failed = true;
    }
  });
</script>

<Seo
  title="OwlRepo | Recommendation"
  description="Recommendations for items to owl search next on MapleLegends. Find outdated prices that need updating."
/>

<h1>Recommendations</h1>

<p>
  Want to know what to upload? Use these ranked tables to determine what's
  valuable.
</p>

<div>
  <label>
    <input
      type="number"
      {...LIMITS["rec-age"]}
      onblur={() => (threshold_age = rounded("rec-age", threshold_age))}
      bind:value={threshold_age}
    />
    <input
      type="range"
      {...LIMITS["rec-age"]}
      aria-label="age threshold"
      bind:value={threshold_age}
    /> age threshold
  </label>
</div>
<div>
  <label>
    <input
      type="number"
      {...LIMITS["rec-search"]}
      onblur={() =>
        (threshold_search = rounded("rec-search", threshold_search))}
      bind:value={threshold_search}
    />
    <input
      type="range"
      {...LIMITS["rec-search"]}
      aria-label="search threshold"
      bind:value={threshold_search}
    /> search threshold
  </label>
</div>
<div>
  <label>
    <input
      type="number"
      {...LIMITS["rec-price"]}
      onblur={() => (threshold_price = rounded("rec-price", threshold_price))}
      bind:value={threshold_price}
    />
    <input
      type="range"
      {...LIMITS["rec-price"]}
      aria-label="price threshold"
      bind:value={threshold_price}
    /> price threshold
  </label>
</div>

<p>
  Items with greater than {search} search results and valued more than
  {price}
  mesos are sorted by value. All other items are sorted by the number of results.
</p>

{#if last_modified}
  <p><i>Last updated {last_modified}.</i></p>
{/if}

{#if failed}
  <LoadError what="The recommendations" />
{/if}

{#if data && predData}
  <Recommendations {data} {predData} threshold_age={age} />
{:else}
  <div style="text-align: center;">
    <Stretch size="60" color="#FF3E00" unit="px" />
  </div>
{/if}
