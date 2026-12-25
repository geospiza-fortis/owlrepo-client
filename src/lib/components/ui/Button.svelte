<script>
  // "click" is the name in the analytics
  // named attributes instead of a spread, which adds 1.5 KB to every page
  /** @type {{ look?: "primary" | "secondary", id?: string, title?: string, disabled?: boolean, expanded?: boolean, click?: string, onclick: (event: MouseEvent) => unknown, children: import("svelte").Snippet }} */
  let {
    look = "secondary",
    id,
    title,
    disabled,
    expanded,
    click,
    onclick,
    children,
  } = $props();
</script>

<button
  type="button"
  class="btn {look === 'primary' ? 'btn-primary' : 'btn-outline-secondary'}"
  aria-expanded={expanded}
  {id}
  {title}
  {disabled}
  data-click={click}
  {onclick}
>
  {@render children()}
</button>

<style>
  button {
    min-height: var(--owl-control);
  }
</style>
