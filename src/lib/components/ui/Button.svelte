<script>
  // named attributes instead of a spread, which adds 1.5 KB to every page
  /** @type {{ look?: "primary" | "secondary", expanded?: boolean, onclick: () => void, children: import("svelte").Snippet }} */
  let { look = "primary", expanded, onclick, children } = $props();
</script>

<button
  type="button"
  class="btn {look === 'primary' ? 'btn-primary' : 'btn-outline-secondary'}"
  aria-expanded={expanded}
  {onclick}
>
  {@render children()}
</button>

<style>
  button {
    min-height: var(--owl-control);
  }
</style>
