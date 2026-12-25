<script>
  /** A few options next to each other, of which one is chosen. With an address,
   * an option is a link, and works without scripts. "click" is its name in the
   * analytics.
   * @type {{ label: string, value: any, options: { value: any, label: string, href?: string, click?: string }[] }} */
  let { label, value = $bindable(), options } = $props();
</script>

<div class="btn-group" role="group" aria-label={label}>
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
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--owl-control);
  }
</style>
