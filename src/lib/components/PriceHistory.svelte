<script>
  import Choice from "#lib/components/ui/Choice.svelte";
  import Plot from "./Plot.svelte";
  import {
    fullRange,
    historyFigure,
    isPriced,
    toSearches,
  } from "#lib/chart/history.js";
  import { dropOutliersBy, validSearches } from "#lib/prices.js";

  /**
   * The prices of an item over time. "range" is the time to show, in milliseconds.
   * Without it, people can choose the time.
   * @type {{ data?: any[], search_item_name?: string, range?: [number, number], showTitle?: boolean }}
   */
  let { data = [], search_item_name, range, showTitle = true } = $props();

  const YEAR = 365.25 * 24 * 3600 * 1000;
  const PERIODS = [
    { value: 1, label: "1 year", click: "period_1" },
    { value: 3, label: "3 years", click: "period_3" },
  ];
  /** The searches that a time needs to be shown at first. */
  const ENOUGH = 8;

  /** @type {"band" | "box"} */
  let mode = $state("band");
  let hideUnusual = $state(true);

  let valid = $derived(toSearches(validSearches(data, search_item_name)));
  let priced = $derived(valid.filter(isPriced));
  let kept = $derived(
    hideUnusual ? dropOutliersBy(priced, (item) => item.p50) : priced,
  );
  let hidden = $derived(priced.length - kept.length);
  // a search without a price tells that when pointing at it
  let shown = $derived.by(() => {
    const isKept = new Set(kept);
    return valid.filter((item) => !isPriced(item) || isKept.has(item));
  });

  // The time before the latest search, and not before today: some items have only
  // old searches.
  let newest = $derived(shown[shown.length - 1]?.time);
  let periods = $derived(
    PERIODS.filter(({ value }) => value * YEAR < newest - shown[0]?.time),
  );
  let chosen = $state();
  let period = $derived(
    chosen ??
      periods.find(
        ({ value }) =>
          shown.filter(({ time }) => time > newest - value * YEAR).length >=
          ENOUGH,
      )?.value ??
      0,
  );
  /** @type {[number, number]} */
  let full = $derived(
    range ??
      (period
        ? [newest - period * YEAR, newest + period * YEAR * 0.03]
        : fullRange(shown)),
  );
</script>

<div class="controls">
  {#if showTitle}
    <h3>{search_item_name || "Unknown item"}</h3>
  {:else}
    <h2>Price history</h2>
  {/if}
  <div class="choices">
    {#if !range && periods.length}
      <Choice
        label="Time"
        options={[...periods, { value: 0, label: "All", click: "period_all" }]}
        bind:value={() => period, (value) => (chosen = value)}
      />
    {/if}
    <Choice
      label="Look of the chart"
      options={[
        { value: "band", label: "Band", click: "chart_band" },
        { value: "box", label: "Box", click: "chart_box" },
      ]}
      bind:value={mode}
    />
  </div>
  <label
    title="Leaves out searches whose median is far from the others, and does not make room for single extreme prices"
  >
    <input
      class="form-check-input"
      type="checkbox"
      data-setting="hide_unusual"
      bind:checked={hideUnusual}
    />
    Hide unusual prices
  </label>
</div>

{#if data.length && !priced.length}
  <p>No price could be read in the searches of this item.</p>
{:else}
  <div class="legend">
    <span><i class="median"></i>median</span>
    <span><i class="typical"></i>typical range</span>
    {#if mode === "box"}
      <span><i class="whisker"></i>lowest to highest</span>
    {/if}
    {#if hidden}
      <span class="hidden">{hidden} of {priced.length} searches hidden</span>
    {/if}
  </div>
  <Plot
    label="Prices of {search_item_name} over time"
    height={320}
    {full}
    figure={(size) =>
      historyFigure(
        shown,
        {
          mode,
          isCut: hideUnusual,
          latest: priced[priced.length - 1]?.p50,
        },
        size,
      )}
  />
{/if}

<style>
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 1rem;
    margin: 0.5rem 0;
  }
  .choices {
    display: contents;
  }
  h2,
  h3 {
    width: 100%;
    margin: 0.5rem 0 0.25rem;
  }
  label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: var(--owl-control);
  }
  input {
    margin: 0;
  }
  .legend {
    color: var(--owl-quiet-text);
    font-size: 0.875rem;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.25rem;
  }
  .hidden {
    margin-left: auto;
  }
  .legend i {
    display: inline-block;
    width: 18px;
    margin-right: 0.4rem;
    border-top: 2px solid var(--owl-chart-median);
    vertical-align: middle;
  }
  .legend .typical {
    height: 12px;
    border: 0;
    border-radius: 2px;
    background: rgba(var(--owl-chart), 0.5);
  }
  .legend .whisker {
    border-color: rgb(var(--owl-chart));
  }
  /* the switch is next to the title, so that the chart starts earlier */
  @media (max-width: 575.98px) {
    .controls {
      justify-content: space-between;
    }
    h2,
    h3 {
      width: auto;
      margin: 0;
    }
    .choices {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1rem;
      order: 1;
      width: 100%;
    }
    .legend {
      gap: 0 0.7rem;
      font-size: 0.8125rem;
    }
  }
</style>
