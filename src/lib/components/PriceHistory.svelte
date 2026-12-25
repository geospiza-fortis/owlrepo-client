<script>
  import { sortBy } from "lodash-es";
  import moment from "moment";
  import Choice from "#lib/components/ui/Choice.svelte";
  import Plot from "./Plot.svelte";
  import { historyChart } from "#lib/charts.js";
  import { isNumber } from "#lib/missing.js";
  import { dropOutliersBy, validSearches } from "#lib/prices.js";

  /**
   * The prices of an item over time. "days" is the time to show until today.
   * Without it, people can choose the years before the latest search.
   * @type {{ data?: any[], search_item_name?: string, days?: number, showTitle?: boolean }}
   */
  let { data = [], search_item_name, days, showTitle = true } = $props();

  const PERIODS = [
    { value: 1, label: "1 year", click: "period_1" },
    { value: 3, label: "3 years", click: "period_3" },
    { value: 100, label: "All", click: "period_all" },
  ];

  let look = $state("band");
  let hideUnusual = $state(true);
  let chosen = $state();

  // oldest first
  let priced = $derived(
    sortBy(
      validSearches(data, search_item_name).filter(({ p50 }) => isNumber(p50)),
      "search_item_timestamp",
    ),
  );
  let latest = $derived(priced[priced.length - 1]);
  let usual = $derived(dropOutliersBy(priced, (item) => item.p50));
  // the page starts with the latest price, so it is never hidden
  let kept = $derived(
    hideUnusual
      ? priced.filter((item) => item === latest || usual.includes(item))
      : priced,
  );
  let hidden = $derived(priced.length - kept.length);
  let newest = $derived(latest?.search_item_timestamp);

  const yearsBefore = (years) =>
    moment(newest).subtract(years, "years").format();
  // at first the shortest one with a few searches
  let period = $derived(
    chosen ??
      PERIODS.find(
        ({ value }) =>
          kept.filter((item) => item.search_item_timestamp > yearsBefore(value))
            .length >= 8,
      )?.value ??
      100,
  );
  let start = $derived.by(() => {
    if (days) return moment().subtract(days, "days");
    const first = kept[0]?.search_item_timestamp;
    return moment(period === 100 ? first : yearsBefore(period));
  });

  const chart = () =>
    historyChart(kept, {
      isBox: look === "box",
      hideUnusual,
      // whole months, so that no box is cut
      from: start.startOf("month").format("YYYY-MM-DD"),
      to: moment(days ? undefined : newest)
        .endOf("month")
        .format("YYYY-MM-DDTHH:mm"),
      latest: latest?.p50,
    });
</script>

<div class="d-flex flex-wrap align-items-center gap-2 mt-3 mb-2">
  {#if showTitle}
    <h3 class="col-sm-12 me-auto my-0">{search_item_name || "Unknown item"}</h3>
  {:else}
    <h2 class="col-sm-12 me-auto my-0">Price history</h2>
  {/if}
  <label class={showTitle ? "order-1" : "order-sm-1"}>
    <input
      class="form-check-input"
      type="checkbox"
      data-setting="hide_unusual"
      bind:checked={hideUnusual}
    />
    Hide unusual prices
  </label>
  {#if !days}
    <Choice
      label="Time"
      options={PERIODS}
      bind:value={() => period, (value) => (chosen = value)}
    />
  {/if}
  <Choice
    label="Look of the chart"
    options={[
      { value: "band", label: "Band", click: "chart_band" },
      { value: "box", label: "Box", click: "chart_box" },
    ]}
    bind:value={look}
  />
  {#if hidden}
    <span class="small text-muted order-1">
      {hidden} of {priced.length} searches hidden
    </span>
  {/if}
</div>

{#if data.length && !latest}
  <p>No price could be read in the searches of this item.</p>
{:else}
  <Plot label="Prices of {search_item_name} over time" height={320} {chart} />
  {#if look === "box"}
    <p class="small text-muted">
      Each box is typical of the searches of a month
    </p>
  {/if}
{/if}
