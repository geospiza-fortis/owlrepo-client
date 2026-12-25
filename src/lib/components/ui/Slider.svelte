<script>
  /**
   * "exact" adds a field for the number. Without it, the label says the value.
   * "setting" is the name in the analytics.
   * @type {{ label: string, value: number, min: number, max: number, step?: number, exact?: boolean, unit?: string, setting?: string }}
   */
  let {
    label,
    value = $bindable(),
    min,
    max,
    step = 1,
    exact = false,
    unit = "",
    setting,
  } = $props();
  const id = $props.id();
  let slider;

  // the slider already shows the rounded value, and wrong numbers stay as they are
  function round() {
    if (value != null && value >= min && value <= max)
      value = slider.valueAsNumber;
  }
</script>

<div class="slider" class:exact>
  <label for={id}>{label}</label>
  <input
    type="range"
    class="form-range"
    {id}
    {min}
    {max}
    {step}
    bind:this={slider}
    data-setting={setting}
    bind:value
  />
  {#if exact}
    <input
      type="number"
      class="form-control"
      aria-label="{label}, exact value"
      {min}
      {max}
      {step}
      onblur={round}
      bind:value
    />
    <span>{unit}</span>
  {/if}
</div>

<style>
  .slider {
    display: grid;
    grid-template-columns: 17rem minmax(8rem, 20rem);
    gap: 0.25rem var(--owl-space);
    align-items: center;
    margin-bottom: 0.5rem;
  }
  .exact {
    grid-template-columns: 10rem minmax(8rem, 20rem) 7.5rem 3.5rem;
  }
  .form-control {
    height: var(--owl-control);
  }
  .form-range::-webkit-slider-thumb {
    background-color: var(--owl-accent);
  }
  .form-range::-moz-range-thumb {
    background-color: var(--owl-accent);
  }
  @media (max-width: 575.98px) {
    .slider {
      grid-template-columns: 1fr;
    }
    .exact {
      grid-template-columns: 1fr 7.5rem 3.5rem;
    }
    label {
      grid-column: 1 / -1;
    }
    .form-range {
      height: var(--owl-control);
    }
  }
</style>
