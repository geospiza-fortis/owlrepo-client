<script module>
  export const PERIODS = [
    { value: 0.5, label: "6 months", click: "period_half" },
    { value: 1, label: "1 year", click: "period_1" },
    { value: 3, label: "3 years", click: "period_3" },
    { value: 100, label: "All", click: "period_all" },
  ];
</script>

<script>
  import { downloadJSON } from "#lib/download.js";
  import { CORE_SCROLLS } from "#lib/scrolls.js";
  import LoadError from "#lib/components/LoadError.svelte";
  import Preload from "#lib/components/Preload.svelte";
  import PriceHistory from "#lib/components/PriceHistory.svelte";
  import { countBy, maxBy } from "lodash-es";
  import moment from "moment";
  import { onMount } from "svelte";

  // older versions of the site also use this
  const PAGE_URL = "/api/v2/pages/charts";

  // the page shows the choice
  /** @type {{ years?: number }} */
  let { years = $bindable() } = $props();
  let history = $state.raw([]);
  let failed = $state(false);

  /** The shortest period in which each scroll has a line. */
  function getShortest() {
    const newest = maxBy(history, "search_item_timestamp");
    const lines = PERIODS.map(({ value }) => {
      const start = moment(newest?.search_item_timestamp)
        .subtract(value, "years")
        .format();
      const shown = history.filter(
        (item) => item.p50 && item.search_item_timestamp > start,
      );
      const counts = countBy(shown, "search_item");
      return CORE_SCROLLS.every((name) => counts[name] > 1);
    });
    return PERIODS[lines.indexOf(true)]?.value ?? 100;
  }

  async function load() {
    failed = false;
    try {
      history = (await downloadJSON(PAGE_URL)).history;
      years ??= getShortest();
    } catch (err) {
      console.error(err);
      failed = true;
    }
  }
  onMount(load);
</script>

<Preload href={PAGE_URL} />

{#if failed}
  <LoadError what="The prices" retry={load} />
{:else}
  <div class="row gx-3" data-loading={history.length ? undefined : true}>
    {#each CORE_SCROLLS as name}
      <div class="col-md-6 col-lg-4">
        <PriceHistory
          data={history}
          search_item_name={name}
          years={years ?? 100}
        />
      </div>
    {/each}
  </div>
{/if}
