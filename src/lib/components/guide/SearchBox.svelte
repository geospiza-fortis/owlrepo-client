<script>
  import { run } from "svelte/legacy";

  import { noteSearch } from "#lib/analytics.js";
  import PageSearch from "#lib/components/PageSearch.svelte";
  import { createSearch } from "#lib/item-search.js";

  let { data = [], result = $bindable(), loaded = true } = $props();

  let value = $state("");

  let search = $derived(
    createSearch(data, ({ category, stat }) => `${category} ${stat}`),
  );
  run(() => {
    result = value.trim() ? search(value) : data;
  });
  $effect(() => {
    if (loaded) noteSearch(value, result.length);
  });
</script>

<PageSearch label="Search items" id="search-box" bind:value />
<span class="text-nowrap" role="status">
  {#if loaded}{result.length} items{/if}
</span>
