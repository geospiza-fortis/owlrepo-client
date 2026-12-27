<script>
  import { run } from "svelte/legacy";

  import { noteSearch } from "#lib/analytics.js";
  import PageSearch from "#lib/components/PageSearch.svelte";
  import Fuse from "fuse.js";
  import { escapeRegExp } from "lodash-es";

  // "shown" is without a search, which looks at all data
  let {
    data,
    shown,
    result = $bindable(),
    value = $bindable(""),
    loaded = true,
  } = $props();

  // the long and the short names in the same words
  const simplify = (text) =>
    text
      .toLowerCase()
      .replace(/[[\]]/g, "")
      .replace(/one[- ]handed/g, "1h")
      .replace(/two[- ]handed/g, "2h")
      .replace(/magic att/g, "m.att");

  let texts = $derived(
    data.map((row) => ({
      row,
      text: simplify(
        `${row.category} ${row.stat} ${row.percent} ${row.search_item}`,
      ),
    })),
  );
  let fuse = $derived(
    new Fuse(texts, {
      includeScore: true,
      keys: ["text"],
      threshold: 0.4,
      ignoreLocation: true,
      ignoreFieldNorm: true,
      // all words have to match
      useExtendedSearch: true,
    }),
  );

  function search(query) {
    // each word starts a word of the item, but 10 is not 100
    const words = query.split(/\s+/).map((word) => {
      const end = /\d$/.test(word) ? "(?!\\d)" : "";
      return new RegExp(`(^|\\s)${escapeRegExp(word)}${end}`);
    });
    const exact = texts.filter(({ text }) => words.every((w) => w.test(text)));
    if (exact.length) return exact;
    // for typos, only what fits best
    const similar = fuse.search(query);
    return similar
      .filter(({ score }) => score < similar[0].score + 1e-6)
      .map(({ item }) => item);
  }

  run(() => {
    const query = simplify(value).trim();
    result = query ? search(query).map(({ row }) => row) : shown;
  });
  $effect(() => {
    if (loaded) noteSearch(value, result.length);
  });

  export function clear() {
    value = "";
    document.getElementById("search-box").focus();
  }
</script>

<PageSearch label="Search items" id="search-box" bind:value />
<span class="text-nowrap" role="status">
  {#if loaded}{result.length} items{/if}
</span>

<style>
  /* nothing moves when the number appears */
  span {
    min-width: 4.5rem;
    min-height: 1.5rem;
  }
</style>
