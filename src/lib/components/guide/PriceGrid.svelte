<script>
  import { sortBy } from "lodash-es";
  import { untrack } from "svelte";
  import { fitColumns } from "#lib/columns.js";
  import Table from "#lib/components/ui/Table.svelte";
  import CardRow from "./CardRow.svelte";
  import { CATEGORIES, cardColor } from "#lib/guide.js";

  /**
   * @typedef {Object} Props
   * @property {Object<string, any[]>} groups rows of each category
   * @property {string} metric
   * @property {number} age
   * @property {boolean} searching
   */

  /** @type {Props} */
  let { groups, metric, age, searching } = $props();

  const TITLES = {
    coins: "Prestigious Coin",
    mastery: "Mastery Book",
    etc: "Et cetera",
    ores: "Ores",
  };

  // for the links to the cards on a phone
  const SHORT = { coins: "Coins", etc: "Etc", ores: "Ores", mastery: "Books" };

  let grid = $state();
  let width = $state(0);
  let fontSize = $state(0);

  // Measured after the first render. Names can wrap, so rows differ in height.
  let columns = $state(1);
  let frameHeight = $state(111);
  // less empty space on a phone, and for the few rows of a search
  let tight = $derived(searching || columns === 1);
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
    const size = `${width} ${fontSize} ${tight}`;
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
      previous.columns = 0;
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

{#if !searching}
  <nav data-area="jump" aria-label="Cards">
    {#each categories as { key } (key)}
      <a href="#card-{key}" data-click={key}>{SHORT[key] ?? `${key}%`}</a>
    {/each}
  </nav>
{/if}
<div class="guide" class:tight bind:this={grid} bind:clientWidth={width}>
  <div class="font-size" bind:clientHeight={fontSize}></div>
  {#each cards as { key, part, rows, starts } (`${key}-${part}`)}
    <div
      class="slot"
      class:starts-column={starts}
      id={part ? null : `card-${key}`}
    >
      <div class="card" style:--card={cardColor(key)}>
        <div class="card-header">
          <h2>
            {TITLES[key] ?? `${key}% Scrolls`}
            {#if part}<small>(continued)</small>{/if}
          </h2>
        </div>

        <div class="card-body">
          <Table look="card">
            <tbody>
              {#each rows as row (row.search_item)}
                <CardRow {row} {metric} {age} />
              {/each}
            </tbody>
          </Table>
        </div>
      </div>
    </div>
  {/each}
</div>

<style>
  .guide {
    color: var(--owl-card-text);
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

  .card {
    --bs-card-bg: var(--card);
    --bs-card-cap-bg: transparent;
    --bs-body-color: var(--owl-card-text);
    /* keeps the hover box in one piece at the end of a column */
    display: inline-block;
    line-height: var(--bs-body-line-height);
    width: 100%;
    margin-bottom: 0.75rem;
  }

  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.25rem;
  }

  .guide :global(.table) {
    --bs-table-bg: transparent;
  }

  .guide :global(.table > :not(caption) > * > *) {
    box-shadow: none;
  }

  .tight h2,
  .tight :global(.table) {
    margin: 0;
  }

  .tight .card-body {
    padding-block: 0.25rem;
  }

  .tight :global(tr:last-child > td) {
    border: 0;
  }

  nav {
    display: none;
  }

  @media (max-width: 767.98px) {
    nav {
      display: flex;
      justify-content: space-between;
    }

    nav > a {
      padding: 0.5rem 0;
      font-size: 0.875rem;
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
