<script>
  import Marker from "./Marker.svelte";

  // "controls" is the ID of what the button opens, which also gets a marker
  // "click" is the name in the analytics
  // named attributes instead of a spread, which adds 1.5 KB to every page
  /** @type {{ look?: "primary" | "secondary", id?: string, title?: string, disabled?: boolean, expanded?: boolean, controls?: string, click?: string, onclick: (event: MouseEvent) => unknown, children: import("svelte").Snippet }} */
  let {
    look = "secondary",
    id,
    title,
    disabled,
    expanded,
    controls,
    click,
    onclick,
    children,
  } = $props();
</script>

<button
  type="button"
  class="btn {look === 'primary' ? 'btn-primary' : 'btn-outline-secondary'}"
  aria-expanded={expanded}
  aria-controls={controls}
  {id}
  {title}
  {disabled}
  data-click={click}
  {onclick}
>
  {#if controls}<Marker open={expanded} />{/if}
  {@render children()}
</button>

<style>
  button {
    min-height: var(--owl-control);
  }
</style>
