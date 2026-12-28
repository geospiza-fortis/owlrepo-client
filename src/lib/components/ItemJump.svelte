<script module>
  const PAGE_URL = "/api/v2/pages/summary";
  const MOST = 6;
</script>

<script>
  import BarSearch from "./BarSearch.svelte";
  import { noteSearch, track } from "#lib/analytics.js";
  import { download } from "#lib/download.js";
  import { toSlug } from "#lib/slug.js";
  import { afterNavigate } from "$app/navigation";
  import { onDestroy, tick } from "svelte";

  let form;
  let value = $state("");
  let open = $state(false);
  let chosen = $state(-1);
  let failed = $state(false);
  // the items and how to search them, only after the first use
  let search = $state.raw(null);
  let formatPrice;
  let expires = 0;
  let loading = false;
  let retry;

  const text = $derived(value.trim());
  const results = $derived(text && search ? search(value, MOST) : []);
  const shown = $derived(open && !!text);
  const href = (item) => `/items/${toSlug(item.search_item)}`;

  async function load() {
    clearTimeout(retry);
    if (loading || Date.now() < expires) return;
    loading = true;
    failed = false;
    try {
      const [{ data, response }, items, utils] = await Promise.all([
        download(PAGE_URL),
        import("#lib/item-search.js"),
        import("#lib/utils.js"),
      ]);
      formatPrice = utils.formatPrice;
      const name = results[chosen]?.search_item;
      search = items.createSearch(items.sortLatest(data));
      // the same item can be in another place now
      chosen = results.findIndex((item) => item.search_item === name);
      showChosen();
      // a late export can have expired already
      const time = Date.parse(response.headers.get("expires") ?? "") || 0;
      expires = Math.max(time, Date.now() + 60_000);
    } catch (err) {
      console.error(err);
      failed = true;
      track("load_error", { what: "The items of the search" });
    }
    loading = false;
  }

  // the results are only the first ones
  $effect(() => {
    if (search) noteSearch(text, results.length);
  });

  async function showChosen() {
    await tick();
    form
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest" });
  }

  function oninput() {
    open = true;
    chosen = -1;
    // after an error, not for every letter
    clearTimeout(retry);
    if (!text) return;
    if (failed) retry = setTimeout(load, 1000);
    else load();
  }
  onDestroy(() => clearTimeout(retry));

  function close() {
    clearTimeout(retry);
    open = false;
    chosen = -1;
  }

  function onkeydown(event) {
    if (event.key === "Escape" && shown) {
      // the browser would also delete the text
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!results.length) return;
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      // -1 is the text itself
      const count = results.length + 1;
      chosen = open ? ((chosen + 1 + step + count) % count) - 1 : 0;
      if (!open) start();
      showChosen();
    } else if (event.key === "Enter" && shown && results[chosen]) {
      // otherwise the form opens the search of Items
      event.preventDefault();
      form.querySelector("[aria-selected=true]").click();
    }
  }

  function start() {
    open = true;
    load();
  }

  afterNavigate(({ type }) => {
    if (type === "enter") {
      // people can be faster than the scripts
      if (form.contains(document.activeElement)) start();
      return;
    }
    value = "";
    close();
    form.querySelector("input").blur();
  });
</script>

<form
  bind:this={form}
  action="/items"
  role="search"
  onfocusin={start}
  onfocusout={(event) => {
    if (!form.contains(event.relatedTarget)) close();
  }}
>
  <BarSearch
    label="Go to an item"
    name="q"
    bind:value
    list={{
      id: "jump-items",
      open: shown && results.length > 0,
      option: shown && results[chosen] ? `jump-item-${chosen}` : undefined,
    }}
    {oninput}
    {onkeydown}
  />
  {#if shown}
    <div class="panel">
      {#if failed || !results.length}
        <p role="status">
          {#if failed && results.length}
            These prices may be out of date.
          {:else if failed}
            The items could not be loaded.
          {:else if search}
            No items match your search.
          {:else}
            Loading the items...
          {/if}
        </p>
      {/if}
      <div
        id="jump-items"
        role="listbox"
        aria-label="Items"
        data-area="suggestions"
      >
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
