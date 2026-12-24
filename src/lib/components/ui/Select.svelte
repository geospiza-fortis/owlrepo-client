<script>
  /** @type {{ label: string, value: any, options: any[] }} */
  let { label, value = $bindable(), options } = $props();
</script>

<label>
  {label}
  <select class="form-select" bind:value>
    {#each options as option}
      <option value={option}>{option}</option>
    {/each}
  </select>
</label>

<style>
  label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
  select {
    width: auto;
    min-height: var(--owl-control);
  }
</style>
