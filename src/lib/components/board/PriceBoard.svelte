<script>
  import { noteSearch } from "#lib/analytics.js";
  import { createBoards, FRESH_DAYS, searchBoards } from "#lib/board.js";
  import LoadError from "#lib/components/LoadError.svelte";
  import PageSearch from "#lib/components/PageSearch.svelte";
  import Preload from "#lib/components/Preload.svelte";
  import { downloadJSON } from "#lib/download.js";
  import { topBar } from "#lib/top-bar.svelte.js";
  import { onMount } from "svelte";
  import PriceDetails from "./PriceDetails.svelte";
  import PriceTable from "./PriceTable.svelte";

  const PAGE_URL = "/api/v2/pages/home";
  // the boards that are on top of each other, like columns of a paper
  const PARTS = {
    goods: [
      ["armor"],
      ["weapons", "accessories"],
      ["coins", "et-cetera", "ores"],
    ],
    books: [
      ["warrior"],
      ["magician"],
      ["bowman"],
      ["thief", "all-jobs"],
      ["pirate", "other-books"],
    ],
  };
  const JUMPS = {
    armor: "Armor",
    weapons: "Weapons",
    accessories: "Accessories",
    coins: "Etc",
    warrior: "Books",
  };

  // raw, since the prices never change and tracking each of them takes time
  let all = $state.raw([]);
  let failed = $state(false);
  let loaded = $state(false);
  let search = $state("");

  const boards = $derived(search.trim() ? searchBoards(all, search) : all);
  const cells = $derived(
    boards.flatMap(({ rows }) => rows.flatMap((row) => row.cells)),
  );
  // without a mark, the search is about the whole row
  const count = $derived(cells.filter((cell) => cell?.latest).length);
  const parts = $derived(
    Object.entries(PARTS)
      .map(([name, stacks]) => ({
        name,
        stacks: stacks
          .map((ids) =>
            boards.filter((b) => ids.includes(b.id) && b.rows.length),
          )
          .filter((stack) => stack.length),
      }))
      .filter(({ stacks }) => stacks.length),
  );

  $effect(() => {
    if (loaded) noteSearch(search, count);
  });

  onMount(async () => {
    try {
      const { index, category } = await downloadJSON(PAGE_URL);
      all = createBoards(index, category);
      loaded = true;
    } catch (err) {
      console.error(err);
      failed = true;
    }
  });
</script>

<Preload href={PAGE_URL} />

<div class="controls">
  <PageSearch label="Search prices" id="search-box" bind:value={search} />
  <span class="count" role="status"
    >{#if loaded}{count} {count === 1 ? "price" : "prices"}{/if}</span
  >
  <span class="legend">
    Median price. <b class="new">•</b> last {FRESH_DAYS} days,
    <span class="old">grey older</span>, <b class="high">bold from 1m</b>
  </span>
</div>

{#if failed}
  <LoadError what="The prices" />
{:else}
  <div
    class="board"
    class:under-bar={topBar.stays}
    class:loading={!loaded}
    data-loading={loaded ? undefined : true}
  >
    {#if loaded && !parts.length}
      <p>
        No prices match your search.
        <a href="/items?q={encodeURIComponent(search)}">Search all items</a>
      </p>
    {/if}
    <PriceDetails {cells}>
      <div class="parts">
        {#each parts as { name, stacks } (name)}
          <div class={name}>
            {#each stacks as stack (stack[0].id)}
              <div class="stack">
                {#each stack as board (board.id)}
                  <PriceTable {board} />
                {/each}
              </div>
            {/each}
          </div>
        {/each}
      </div>
    </PriceDetails>
    {#if !search}
      <nav aria-label="Prices" data-click="jump">
        {#each Object.entries(JUMPS) as [id, text]}
          <a href="#{id}">{text}</a>
        {/each}
      </nav>
    {/if}
  </div>
{/if}

<style>
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 1rem;
    margin-bottom: 0.5rem;
  }
  .count {
    min-width: 5rem;
    min-height: 1.5rem;
  }
  .legend {
    color: var(--owl-quiet-text);
    font-size: 0.8125rem;
  }
  .new {
    color: var(--owl-link);
  }
  .high {
    padding: 0 0.25rem;
    white-space: nowrap;
    background: var(--owl-board-high);
  }
  .old {
    color: var(--owl-board-old);
  }

  .board {
    /* the height of what stays at the top of the screen */
    --bars: 0px;
    /* what the page keeps free above the target of a link */
    --jump: 0px;
    /* the sizes of the tables */
    --text: 0.875rem;
    --row: 0.125rem;
    --side: 0.3125rem;
    --price: 3.625rem;
    --type: 5.875rem;
  }
  /* the footer stays below the screen until the prices are there */
  .loading {
    min-height: 100vh;
  }
  nav {
    display: none;
  }

  .goods,
  .books,
  .stack {
    display: grid;
    align-items: start;
    align-content: start;
    gap: 1.25rem 2rem;
  }
  .parts {
    display: grid;
    gap: 1.75rem 2rem;
  }
  .goods {
    grid-template-columns: repeat(auto-fit, minmax(21rem, 1fr));
  }
  .books {
    --price: 3.375rem;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    column-gap: 1.5rem;
  }
  /* the coins, etc and ores below the scrolls */
  @media (min-width: 768px) and (max-width: 1199.98px) {
    .goods > .stack:nth-child(3) {
      grid-column: 1 / -1;
      grid-template-columns: repeat(3, 1fr);
    }
  }
  /* the coins next to the scrolls */
  @media (min-width: 1200px) {
    .goods {
      grid-template-columns: 5fr 5fr 3.5fr;
    }
  }
  /* everything next to each other */
  @media (min-width: 1700px) {
    .parts {
      grid-template-columns: 2fr 1fr;
    }
    .books {
      --price: 3.625rem;
      display: block;
      columns: 2;
      column-gap: 2rem;
    }
    .books > .stack {
      break-inside: avoid;
      padding-bottom: 1.25rem;
    }
  }
  @media (max-width: 991.98px) {
    .board {
      --text: 0.8125rem;
      --side: 0.1875rem;
      --price: 3.125rem;
      --type: 4.75rem;
    }
    .goods {
      column-gap: 1rem;
    }
  }
  @media (max-width: 767.98px) {
    .board {
      --row: 0.4375rem;
      --type: 5.125rem;
      --jump: -3.5rem;
    }
    .books {
      --price: 3.125rem;
    }
    /* below the search, which stays while it has a text */
    .under-bar {
      --bars: calc(var(--owl-top) + 56px);
    }
    nav {
      position: sticky;
      z-index: 2;
      /* close to the thumb, on top of the tabs */
      bottom: calc(var(--owl-tabs) + env(safe-area-inset-bottom));
      display: flex;
      justify-content: space-between;
      margin: 0 -0.5rem;
      padding: 0 0.75rem;
      border-top: 1px solid var(--owl-line);
      background: var(--bs-body-bg);
    }
    nav a {
      padding: 0 0.25rem;
      line-height: 44px;
    }
  }
</style>
