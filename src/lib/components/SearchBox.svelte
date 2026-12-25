<script>
  import Fuse from "fuse.js";
  import { onMount } from "svelte";
  import { noteSearch } from "#lib/analytics.js";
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
    noteSearch(value, results);
  }

  onMount(async () => {
    updateTable("");
  });

  function oninput(event) {
    updateTable(event.currentTarget.value);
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
