<script module>
  const PAGE_URL = "/api/v2/pages/summary";
  const MOST = 6;
</script>

<script>
  import SearchField from "#lib/components/ui/SearchField.svelte";
  import { downloadJSON } from "#lib/download.js";
  import { toSlug } from "#lib/slug.js";
  import { afterNavigate, goto } from "$app/navigation";

  let form;
  let value = $state("");
  let open = $state(false);
  let chosen = $state(-1);
  let failed = $state(false);
  // the items and how to search them, only after the first use
  let search = $state.raw(null);
  let formatPrice;
  let loading = false;

  const text = $derived(value.trim());
  const results = $derived(text && search ? search(value).slice(0, MOST) : []);
  const shown = $derived(open && !!text);
  const href = (item) => `/items/${toSlug(item.search_item)}`;

  async function load() {
    if (search || loading) return;
    loading = true;
    failed = false;
    try {
      const [items, { searchItems, sortLatest }, utils] = await Promise.all([
        downloadJSON(PAGE_URL),
        import("#lib/item-search.js"),
        import("#lib/utils.js"),
      ]);
      formatPrice = utils.formatPrice;
      const sorted = sortLatest(items);
      search = (value) => searchItems(sorted, value);
    } catch (err) {
      console.error(err);
      failed = true;
    }
    loading = false;
  }

  function onkeydown(event) {
    if (event.key === "Escape" && shown) {
      // the browser would also delete the text
      event.preventDefault();
      open = false;
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!results.length) return;
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      // -1 is the text itself
      const count = results.length + 1;
      chosen = open ? ((chosen + 1 + step + count) % count) - 1 : 0;
      open = true;
    } else if (event.key === "Enter" && shown && results[chosen]) {
      // otherwise the form opens the search of Items
      event.preventDefault();
      goto(href(results[chosen]));
    }
  }

  afterNavigate(() => {
    value = "";
    open = false;
    form.querySelector("input").blur();
  });
</script>

<form
  bind:this={form}
  action="/items"
  role="search"
  onfocusin={() => {
    open = true;
    load();
  }}
  onfocusout={(event) => {
    if (!form.contains(event.relatedTarget)) open = false;
  }}
>
  <SearchField
    bar
    label="Go to an item"
    name="q"
    bind:value
    list={{
      id: "jump-items",
      open: shown && results.length > 0,
      option: shown && results[chosen] ? `jump-item-${chosen}` : undefined,
    }}
    oninput={() => {
      open = true;
      chosen = -1;
    }}
    {onkeydown}
  />
  {#if shown}
    <div class="panel">
      <div id="jump-items" role="listbox" aria-label="Items">
        {#each results as item, i}
          <!-- the field keeps the focus, and the keyboard of the phone stays -->
          <a
            id="jump-item-{i}"
            role="option"
            aria-selected={i === chosen}
            tabindex="-1"
            href={href(item)}
            onmousedown={(event) => event.preventDefault()}
          >
            <span>{item.search_item}</span>
            <span>{formatPrice(item.p50)}</span>
          </a>
        {/each}
      </div>
      {#if !results.length}
        <p role="status">
          {#if failed}
            The items could not be loaded.
          {:else if !search}
            Loading the items...
          {:else}
            No items match your search.
          {/if}
        </p>
      {/if}
    </div>
  {/if}
</form>

<style>
  form {
    display: flex;
    flex: 1;
    min-width: 0;
    position: relative;
  }
  .panel {
    position: absolute;
    top: 48px;
    right: 0;
    left: -48px;
    overflow-y: auto;
    max-height: 60vh;
    border-radius: 0.375rem;
    background: var(--bs-white);
    box-shadow: 0 0.5rem 1rem var(--owl-hover-box);
    color: var(--bs-gray-900);
  }
  a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    min-height: 48px;
    padding: 0.25rem 1rem;
    border-bottom: 1px solid var(--bs-gray-300);
    color: inherit;
  }
  a:last-child {
    border-bottom: 0;
  }
  a:hover,
  a[aria-selected="true"] {
    background: var(--bs-gray-300);
    text-decoration: none;
  }
  p {
    margin: 0;
    padding: 0.75rem 1rem;
  }
</style>
