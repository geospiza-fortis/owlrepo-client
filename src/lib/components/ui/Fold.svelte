<script>
  import Marker from "./Marker.svelte";

  /** A line of text that opens and closes something below it.
   * @type {{ open: boolean, onclick: () => void, children: import("svelte").Snippet }} */
  let { open, onclick, children } = $props();
</script>

<button type="button" aria-expanded={open} {onclick}>
  <Marker {open} />
  <span class="text-truncate">{@render children()}</span>
</button>

<style>
  button {
    display: flex;
    align-items: center;
    width: 100%;
    min-height: var(--owl-control);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    text-align: left;
  }
</style>
