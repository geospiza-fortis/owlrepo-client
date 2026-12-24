<script module>
  // The search of a page with its own list. On a computer it is a field in the
  // page, and on a phone the same field is in the bar at the top. The page also
  // needs "ownSearch: true" in its data, so that the bar has no other search.
</script>

<script>
  import SearchField from "#lib/components/ui/SearchField.svelte";
  import { topBar } from "#lib/top-bar.svelte.js";

  /** @type {{ label: string, phoneLabel?: string, id?: string, value?: string, oninput?: (event: any) => void, onkeyup?: (event: any) => void }} */
  let {
    label,
    phoneLabel = label,
    id,
    value = $bindable(""),
    oninput,
    onkeyup,
  } = $props();

  let phone = $state(true);
  let focused = $state(false);
  // so that people see why the list is short
  let stays = $derived(focused || !!value);

  $effect(() => {
    const query = matchMedia("(max-width: 767.98px)");
    const update = () => (phone = query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  });

  $effect(() => {
    topBar.stays = stays;
    return () => (topBar.stays = false);
  });
</script>

<div
  class="page-search"
  class:stays
  onfocusin={() => (focused = true)}
  onfocusout={() => (focused = false)}
>
  <SearchField
    bar
    label={phone ? phoneLabel : label}
    {id}
    bind:value
    {oninput}
    {onkeyup}
  />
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
      top: 6px;
      right: var(--owl-side);
      left: calc(var(--owl-side) + 48px);
      display: flex;
      visibility: visible;
      font-family: var(--bs-body-font-family);
    }
    .stays {
      position: fixed;
    }
  }
</style>
