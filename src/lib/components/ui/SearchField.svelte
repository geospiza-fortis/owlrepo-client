<script>
  /** @type {{ label: string, id?: string, value?: string, oninput?: (event: any) => void, onkeyup?: (event: any) => void }} */
  let { label, id, value = $bindable(""), oninput, onkeyup } = $props();
</script>

<input
  type="search"
  class="form-control"
  placeholder={label}
  aria-label={label}
  {id}
  bind:value
  {oninput}
  {onkeyup}
/>

<style>
  input {
    flex: 1 1 12rem;
    min-width: 0;
    width: 100%;
    max-width: 24rem;
    min-height: var(--owl-control);
  }
  @media (max-width: 575.98px) {
    input {
      max-width: none;
    }
  }
</style>
