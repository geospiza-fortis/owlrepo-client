<script>
  /** "setting" is the name in the analytics.
   * @type {{ label: string, value: number, min: number, max: number, step?: number, setting?: string }} */
  let { label, value = $bindable(), min, max, step = 1, setting } = $props();
  const id = $props.id();
</script>

<div class="slider">
  <label for={id}>{label}</label>
  <input
    type="range"
    class="form-range"
    {id}
    {min}
    {max}
    {step}
    data-setting={setting}
    bind:value
  />
</div>

<style>
  .slider {
    display: grid;
    grid-template-columns: 17rem minmax(8rem, 20rem);
    gap: 0.25rem var(--owl-space);
    align-items: center;
    margin-bottom: 0.5rem;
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
    .form-range {
      height: var(--owl-control);
    }
  }
</style>
