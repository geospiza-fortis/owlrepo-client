<script>
  import Fuse from "fuse.js";
  import { onMount, untrack } from "svelte";
  import PageSearch from "./PageSearch.svelte";
  import SearchField from "./ui/SearchField.svelte";

  /**
   * @typedef {Object} Props
   * @property {any} itemData - Do I really need to provide the itemData alongside the table?
   * @property {any} table
   * @property {any} keys
   * @property {any} [initialSort]
   * @property {any} [term]
   * @property {string} [phoneLabel] If this is the search of the page, which is
   *   in the bar at the top of a phone, what it says there
   */

  /** @type {Props} */
  let {
    itemData,
    table,
    keys,
    initialSort = [],
    term = $bindable(null),
    phoneLabel,
  } = $props();

  let fuse = $derived(
    new Fuse(itemData, {
      includeScore: true,
      keys: keys,
    }),
  );
  let results = $derived(itemData.length);

  // for our debounce callback
  let timeout = null;

  async function updateTable(value) {
    if (!table) {
      return;
    }
    if (!value.trim()) {
      await table.replaceData(itemData);
      // sort and unset sorting
      await table.setSort(initialSort);
      table.clearSort();
      results = itemData.length;
    } else {
      table.clearSort();
      let data = fuse.search(value);
      await table.replaceData(data.map((d) => d.item));
      results = data.length;
    }
    term = value.trim();
  }

  onMount(async () => {
    updateTable("");
  });

  // the field can be used before the table is there
  let value = $state("");
  let waiting = true;
  $effect(() => {
    if (!table || !waiting) return;
    waiting = false;
    const typed = untrack(() => value);
    if (typed) updateTable(typed);
  });

  // https://schier.co/blog/wait-for-user-to-stop-typing-using-javascript
  async function debounce(value) {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      // Add an event to determine how often the search is being used. The
      // actual term is not useful, but the first item in the table should
      // be enough to be a signal of what should be updated.
      if (value) {
        let term = "__unknown__";
        let row = table.getData("visible")[0];
        if (row) {
          term = row[keys[0]];
        }
        // https://developers.google.com/gtagjs/reference/event#search
        gtag("event", "search", {
          search_term: term,
        });
      }
    }, 1000);
  }
</script>

<div>
  {#if phoneLabel}
    <PageSearch
      label="Search items"
      {phoneLabel}
      bind:value
      oninput={(e) => updateTable(e.currentTarget.value)}
      onkeyup={(e) => debounce(e.currentTarget.value)}
    />
  {:else}
    <SearchField
      label="Search items"
      oninput={(e) => updateTable(e.currentTarget.value)}
      onkeyup={(e) => debounce(e.currentTarget.value)}
    />
  {/if}
  <span class="text-nowrap" role="status">{results} items</span>
</div>

<style>
  div {
    display: flex;
    flex: 1 1 14rem;
    align-items: center;
    gap: 0.75rem;
  }
</style>
