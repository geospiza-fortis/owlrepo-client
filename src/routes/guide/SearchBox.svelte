<script>
  import { run } from "svelte/legacy";

  import SearchField from "#lib/components/ui/SearchField.svelte";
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
</script>

<SearchField
  label="Search items"
  id="search-box"
  oninput={(e) => (value = e.currentTarget.value)}
/>
<span class="text-nowrap" role="status">
  {#if loaded}{result.length} items{/if}
</span>
