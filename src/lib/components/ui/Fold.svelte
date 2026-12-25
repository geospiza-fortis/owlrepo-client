<script>
  /** A line of text that opens and closes something below it.
   * @type {{ open: boolean, controls?: string, click?: string, onclick: () => void, children: import("svelte").Snippet }} */
  let { open, controls, click, onclick, children } = $props();
</script>

<button
  type="button"
  aria-expanded={open}
  aria-controls={controls}
  data-click={click}
  {onclick}
>
  <span class="marker" class:open aria-hidden="true"></span>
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
  .marker {
    flex: none;
    margin-right: 0.6rem;
    border: 0.35rem solid transparent;
    border-right-width: 0;
    border-left: 0.6rem solid currentColor;
  }
  .open {
    transform: rotate(90deg);
  }
</style>
