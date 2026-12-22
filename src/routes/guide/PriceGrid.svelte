<script>
  import { sortBy } from "lodash-es";
  import { untrack } from "svelte";
  import { fitColumns } from "#lib/columns.js";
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
  let fontSize = $state(0);

  // Measured after the first render. Names can wrap, so rows differ in height.
  let columns = $state(1);
  let frameHeight = $state(111);
  let rowHeights = $state.raw(new Map());
  let measuredFor = "";

  let categories = $derived(
    CATEGORIES.filter((key) => key in groups).map((key) => ({
      key,
      rows: sortBy(groups[key], ["category", "stat"]),
    })),
  );

  // the first item in each column, to change as little as possible next time
  let previous = { columns: 0, starts: [] };

  let cards = $derived.by(() => {
    const starts = fitColumns(
      categories.map(({ rows }) =>
        rows.map((row) => ({
          id: row.search_item,
          type: row.category,
          height: rowHeights.get(row.search_item) ?? 33,
        })),
      ),
      columns,
      frameHeight,
      previous.columns === columns ? previous.starts : undefined,
    );
    previous = { columns, starts };

    const startsColumn = new Set(starts.slice(1));
    return categories.flatMap(({ key, rows }) => {
      const parts = [];
      rows.forEach((row, i) => {
        const starts = startsColumn.has(row.search_item);
        if (i === 0 || starts) {
          parts.push({ key, part: parts.length, rows: [], starts });
        }
        parts.at(-1).rows.push(row);
      });
      return parts;
    });
  });

  // A focused link can move to another card, which removes the focus
  let focused = null;
  $effect.pre(() => {
    void cards; // run again when these change
    const element = document.activeElement;
    const row = grid?.contains(element) && element.closest("[data-item]");
    focused = row ? row.getAttribute("data-item") : null;
  });

  // Runs before the browser paints, so nothing moves on the screen. Reading
  // sizes is slow, so only rows that are new are measured.
  $effect(() => {
    const size = `${width} ${fontSize}`;
    const known = untrack(() => rowHeights);
    const resized = size !== measuredFor;
    const isNew = ({ search_item }) => resized || !known.has(search_item);
    if (!grid || !categories.some(({ rows }) => rows.some(isNew))) return;

    const heights = new Map(resized ? [] : known);
    for (const row of grid.querySelectorAll("[data-item]")) {
      if (!heights.has(row.dataset.item)) {
        heights.set(row.dataset.item, row.getBoundingClientRect().height);
      }
    }
    if (resized) {
      measuredFor = size;
      // the number of columns is set in the styles below
      columns = parseInt(getComputedStyle(grid).columnCount) || 1;
      const slot = grid.querySelector(".slot");
      const rows = [...slot.querySelectorAll("[data-item]")];
      frameHeight = rows.reduce(
        (sum, row) => sum - heights.get(row.dataset.item),
        slot.getBoundingClientRect().height,
      );
    }
    rowHeights = heights;
  });

  $effect(() => {
    void cards; // run again when these change
    if (!focused || grid.contains(document.activeElement)) return;
    const row = grid.querySelector(`[data-item="${CSS.escape(focused)}"]`);
    row?.querySelector("a").focus({ preventScroll: true });
  });
</script>

<div class="guide" bind:this={grid} bind:clientWidth={width}>
  <div class="font-size" bind:clientHeight={fontSize}></div>
  {#each cards as { key, part, rows, starts } (`${key}-${part}`)}
    <div class="slot" class:starts-column={starts}>
      <div class="card" style="background-color: {getBackgroundColor(key)};">
        <div
          class="card-header"
          style="background-color: {getBackgroundColor(key)};"
        >
          <h5>
            {TITLES[key] ?? `${key}% Scrolls`}
            {#if part}<small>(continued)</small>{/if}
          </h5>
        </div>

        <div class="card-body">
          <table
            class="table table-sm table-hover"
            style="background-color: {getBackgroundColor(key)};"
          >
            <tbody>
              {#each rows as row (row.search_item)}
                <CardRow {row} {metric} {age} />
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

  /* changes its size with the font, to notice that */
  .font-size {
    position: absolute;
    width: 1px;
    height: 1em;
    visibility: hidden;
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
