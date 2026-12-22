<script>
  import { sortBy } from "lodash-es";
  import { untrack } from "svelte";
  import { countParts, fitColumns } from "$lib/columns.js";
  import CardRow from "./CardRow.svelte";
  import { CATEGORIES, getBackgroundColor } from "./index.js";

  /**
   * @typedef {Object} Props
   * @property {Object<string, any[]>} groups rows of each category
   * @property {string} metric
   * @property {number} age
   */

  /** @type {Props} */
  let { groups, metric, age } = $props();

  const TITLES = {
    coins: "Prestigious Coin",
    mastery: "Mastery Book",
    etc: "Et cetera",
    ores: "Ores",
  };

  let grid = $state();
  let width = $state(0);
  let screen = $state(0);

  // Measured after the first render. Names can wrap, so rows differ in height.
  let columns = $state(1);
  let frameHeight = $state(111);
  let rowHeights = $state.raw(new Map());

  let categories = $derived(
    CATEGORIES.filter((key) => key in groups).map((key) => ({
      key,
      rows: sortBy(groups[key], ["category", "stat"]),
    })),
  );

  let cards = $derived.by(() => {
    const height = (rows) =>
      rows.reduce(
        (sum, row) => sum + (rowHeights.get(row.search_item) ?? 33),
        frameHeight,
      );
    const parts = countParts(
      categories.map(({ rows }) => height(rows)),
      columns,
      screen,
    );
    const cards = categories.flatMap(({ key, rows }, i) => {
      const size = Math.ceil(rows.length / parts[i]);
      return Array.from(
        { length: Math.ceil(rows.length / size) },
        (_, part) => ({
          key,
          part,
          rows: rows.slice(part * size, (part + 1) * size),
        }),
      );
    });
    const starts = new Set(
      fitColumns(
        cards.map(({ rows }) => height(rows)),
        columns,
      ),
    );
    return cards.map((card, i) => ({
      ...card,
      startsColumn: i > 0 && starts.has(i),
    }));
  });

  // Runs before the browser paints, so nothing moves on the screen
  $effect(() => {
    categories;
    width;
    if (!grid) return;
    // the number of columns is set in the styles below
    columns = parseInt(getComputedStyle(grid).columnCount) || 1;

    const heights = new Map();
    let sum = 0;
    for (const row of grid.querySelectorAll("tr[data-item]")) {
      const { height } = row.getBoundingClientRect();
      heights.set(row.dataset.item, height);
      sum += height;
    }
    if (!heights.size) return;
    const slots = grid.querySelectorAll(".slot");
    let total = 0;
    for (const slot of slots) total += slot.getBoundingClientRect().height;
    frameHeight = (total - sum) / slots.length;
    const before = untrack(() => rowHeights);
    const changed = [...heights].some(([key, x]) => before.get(key) !== x);
    if (changed) rowHeights = new Map([...before, ...heights]);
  });
</script>

<svelte:window bind:innerHeight={screen} />

<div class="guide" bind:this={grid} bind:clientWidth={width}>
  {#each cards as { key, part, rows, startsColumn } (`${key}-${part}`)}
    <div class="slot" class:starts-column={startsColumn}>
      <div class="card" style="background-color: {getBackgroundColor(key)};">
        <div
          class="card-header"
          style="background-color: {getBackgroundColor(key)};"
        >
          <h5>{TITLES[key] ?? `${key}% Scrolls`}</h5>
        </div>

        <div class="card-body">
          <table
            class="table table-sm table-hover"
            style="background-color: {getBackgroundColor(key)};"
          >
            <tbody>
              {#each rows as row, i}
                <CardRow {row} {metric} {age} id={`row${key}-${part}-${i}`} />
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  {/each}
</div>

<style>
  .guide {
    color: #000;
    padding: 0 2em;
    column-gap: 1.25rem;
  }

  .slot {
    break-inside: avoid;
    /* no space for descenders below the card */
    line-height: 0;
  }

  .starts-column {
    break-before: column;
  }

  /* Override BS5.3 dark theme variables so inline pastel backgrounds show through */
  .card {
    --bs-card-bg: transparent;
    --bs-card-cap-bg: transparent;
    --bs-body-color: #000;
    /* keeps the hover box in one piece at the end of a column */
    display: inline-block;
    line-height: var(--bs-body-line-height);
    width: 100%;
    margin-bottom: 0.75rem;
  }

  .guide :global(.table) {
    --bs-table-bg: transparent;
  }

  .guide :global(.table > :not(caption) > * > *) {
    box-shadow: none;
  }

  @media (max-width: 900px) {
    .guide {
      padding: 0 0.5rem;
    }
  }

  @media (min-width: 550px) {
    .guide {
      column-count: 2;
    }
  }

  @media (min-width: 992px) {
    .guide {
      column-count: 3;
    }
  }

  @media (min-width: 1200px) {
    .guide {
      column-count: 4;
    }
  }

  @media (min-width: 1600px) {
    .guide {
      column-count: 5;
    }
  }
</style>
