<script>
  import Fuse from "fuse.js";
  import { onDestroy, onMount } from "svelte";
  import SearchField from "./ui/SearchField.svelte";

  /**
   * @typedef {Object} Props
   * @property {any} itemData - Do I really need to provide the itemData alongside the table?
   * @property {any} table
   * @property {any} keys
   * @property {any} [initialSort]
   * @property {any} [term]
   */

  /** @type {Props} */
  let {
    itemData,
    table,
    keys,
    initialSort = [],
    term = $bindable(null),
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

  onDestroy(() => clearTimeout(timeout));

  // https://schier.co/blog/wait-for-user-to-stop-typing-using-javascript
  function countSearch(value) {
    clearTimeout(timeout);
    if (!value) return;
    timeout = setTimeout(() => {
      if (!table) return;
      // Add an event to determine how often the search is being used. The
      // actual term is not useful, but the first item in the table should
      // be enough to be a signal of what should be updated.
      let term = "__unknown__";
      let row = table.getData("visible")[0];
      if (row) {
        term = row[keys[0]];
      }
      // https://developers.google.com/gtagjs/reference/event#search
      gtag("event", "search", {
        search_term: term,
      });
    }, 1000);
  }

  function oninput(event) {
    updateTable(event.currentTarget.value);
    countSearch(event.currentTarget.value);
  }
</script>

<div>
  <SearchField label="Search items" {oninput} />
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
