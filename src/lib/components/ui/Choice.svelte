<script>
  /** A few options next to each other, of which one is chosen.
   * @type {{ label: string, value: any, options: { value: any, label: string }[] }} */
  let { label, value = $bindable(), options } = $props();
</script>

<div class="btn-group" role="group" aria-label={label}>
  {#each options as option}
    <button
      type="button"
      class="btn {option.value === value
        ? 'btn-primary'
        : 'btn-outline-secondary'}"
      aria-pressed={option.value === value}
      onclick={() => (value = option.value)}
    >
      {option.label}
    </button>
  {/each}
</div>

<style>
  button {
    min-height: var(--owl-control);
  }
</style>
