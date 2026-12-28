<script>
  /** A few options next to each other, of which one is chosen. With an address,
   * an option is a link, and works without scripts. "click" is its name in the
   * analytics. "grid" is for long names, with two in a row on a phone.
   * @type {{ label: string, grid?: boolean, value: any, options: { value: any, label: string, href?: string, click?: string }[] }} */
  let { label, grid = false, value = $bindable(), options } = $props();
</script>

<div class:btn-group={!grid} class:grid role="group" aria-label={label}>
  {#each options as option}
    {@const chosen = option.value === value}
    {@const look = chosen ? "btn-primary" : "btn-outline-secondary"}
    {#if option.href}
      <a
        class="btn {look}"
        aria-current={chosen ? "true" : undefined}
        href={option.href}
        data-click={option.click}
      >
        {option.label}
      </a>
    {:else}
      <button
        type="button"
        class="btn {look}"
        aria-pressed={chosen}
        data-click={option.click}
        onclick={() => (value = option.value)}
      >
        {option.label}
      </button>
    {/if}
  {/each}
</div>

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr));
    gap: 0.5rem;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--owl-control);
  }
  .grid > .btn {
    padding-inline: 0.25rem;
  }
</style>
