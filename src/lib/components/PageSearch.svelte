<script module>
  // The search of a page with its own list. On a computer it is a field in the
  // page, and on a phone the same field is in the bar at the top. The page also
  // needs "ownSearch: true" in its data, so that the bar has no other search.
</script>

<script>
  import BarSearch from "./BarSearch.svelte";
  import { topBar } from "#lib/top-bar.svelte.js";

  /** @type {{ label: string, phoneLabel?: string, id?: string, value?: string, oninput?: (event: any) => void }} */
  let {
    label,
    phoneLabel = label,
    id,
    value = $bindable(""),
    oninput,
  } = $props();

  let phone = $state(true);

  $effect(() => {
    const query = matchMedia("(max-width: 767.98px)");
    const update = () => (phone = query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  });
</script>

<div class="page-search" class:stays={topBar.stays}>
  <BarSearch label={phone ? phoneLabel : label} {id} bind:value {oninput} />
</div>

<style>
  /* the field is directly in the page */
  .page-search {
    display: contents;
  }
  /* over the space that the bar keeps free */
  @media (max-width: 767.98px) {
    .page-search {
      position: absolute;
      z-index: 1031;
      top: calc(var(--owl-top) + 6px);
      right: var(--owl-right);
      left: calc(var(--owl-left) + 48px);
      display: flex;
      visibility: visible;
      font-family: var(--bs-body-font-family);
    }
    .stays {
      position: fixed;
    }
  }
</style>
