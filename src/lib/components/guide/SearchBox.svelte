<script>
  import { run } from "svelte/legacy";

  import { noteSearch } from "#lib/analytics.js";
  import PageSearch from "#lib/components/PageSearch.svelte";
  import Fuse from "fuse.js";

  let { data = {}, result = $bindable(), loaded = true } = $props();

  let value = $state("");

  let transformed = $derived(
    data.map((row) => ({
      search_key: `${row.category} ${row.stat}`,
      ...row,
    })),
  );

  let fuse = $derived(
    new Fuse(transformed, {
      includeScore: true,
      keys: ["search_key"],
      threshold: 0.4,
    }),
  );
  run(() => {
    result = value ? fuse.search(value).map((row) => row.item) : data;
  });
  $effect(() => {
    if (loaded) noteSearch(value, result.length);
  });
</script>

<PageSearch label="Search items" id="search-box" bind:value />
<span class="text-nowrap" role="status">
  {#if loaded}{result.length} items{/if}
</span>
