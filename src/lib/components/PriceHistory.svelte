<script>
  import { maxBy, sortBy } from "lodash-es";
  import moment from "moment";
  import Choice from "#lib/components/ui/Choice.svelte";
  import Plot from "./Plot.svelte";
  import { historyChart } from "#lib/charts.js";
  import { isNumber } from "#lib/missing.js";
  import { dropOutliersBy, validSearches } from "#lib/prices.js";
  import { toSlug } from "#lib/slug.js";
  import { formatPrice } from "#lib/utils.js";

  /**
   * The prices of an item over time. "years" makes it a small chart without
   * settings, which ends at the newest search in the data, like the ones next to it.
   * @type {{ data?: any[], search_item_name?: string, years?: number, showTitle?: boolean }}
   */
  let { data = [], search_item_name, years, showTitle = true } = $props();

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
  let newest = $derived(
    years
      ? maxBy(data, "search_item_timestamp")?.search_item_timestamp
      : latest?.search_item_timestamp,
  );

  const yearsBefore = (years) =>
    moment(newest).subtract(years, "years").format();
  // at first the shortest one with a few searches
  let period = $derived(
    years ??
      chosen ??
      PERIODS.find(
        ({ value }) =>
          kept.filter((item) => item.search_item_timestamp > yearsBefore(value))
            .length >= 8,
      )?.value ??
      100,
  );
  let start = $derived.by(() => {
    const first = kept[0]?.search_item_timestamp;
    return moment(period === 100 ? first : yearsBefore(period));
  });

  const chart = () =>
    historyChart(kept, {
      isBox: look === "box",
      hideUnusual,
      // whole months, so that no box is cut
      from: start.startOf("month").format("YYYY-MM-DD"),
      to: moment(newest).endOf("month").format("YYYY-MM-DDTHH:mm"),
      latest: latest?.p50,
      isSmall: !!years,
    });
</script>

{#if years}
  <h2 class="d-flex justify-content-between gap-2 h6 mt-3 mb-0">
    <a href="/items/{toSlug(search_item_name)}">{search_item_name}</a>
    {formatPrice(latest?.p50)}
  </h2>
{:else}
  <div class="d-flex flex-wrap align-items-center gap-2 mt-3 mb-2">
    {#if showTitle}
      <h3 class="col-sm-12 me-auto my-0">
        {search_item_name || "Unknown item"}
      </h3>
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
    <Choice
      label="Time"
      options={PERIODS}
      bind:value={() => period, (value) => (chosen = value)}
    />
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
{/if}

{#if data.length && !latest}
  <p>No price could be read in the searches of this item.</p>
{:else}
  <Plot
    label="Prices of {search_item_name} over time"
    height={years ? "var(--owl-small-chart)" : 320}
    {chart}
  />
  {#if look === "box"}
    <p class="small text-muted">
      Each box is typical of the searches of a month
    </p>
  {/if}
{/if}
