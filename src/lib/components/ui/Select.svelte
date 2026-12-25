<script>
  /**
   * The options are values, or { value, label } if the text is different.
   * "setting" is the name in the analytics.
   * @type {{ label: string, value: any, options: any[], setting?: string }}
   */
  let { label, value = $bindable(), options, setting } = $props();
</script>

<label>
  {label}
  <select class="form-select" bind:value data-setting={setting}>
    {#each options as option}
      <option value={option?.label ? option.value : option}>
        {option?.label ?? option}
      </option>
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
