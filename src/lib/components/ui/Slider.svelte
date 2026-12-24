<script>
  /** @type {{ label: string, value: number | undefined, min: number, max: number, step?: number, unit?: string }} */
  let { label, value = $bindable(), min, max, step = 1, unit = "" } = $props();
  const id = $props.id();
</script>

<div class="slider">
  <label for={id}>{label}</label>
  <input type="range" class="form-range" {id} {min} {max} {step} bind:value />
  <input
    type="number"
    class="form-control"
    aria-label="{label}, exact value"
    {min}
    {max}
    {step}
    bind:value
  />
  <span>{unit}</span>
</div>

<style>
  .slider {
    display: grid;
    grid-template-columns: 10rem minmax(8rem, 20rem) 7.5rem 3.5rem;
    gap: 0.25rem var(--owl-space);
    align-items: center;
    margin-bottom: 0.5rem;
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
