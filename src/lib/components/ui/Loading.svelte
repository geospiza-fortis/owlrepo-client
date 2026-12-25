<script>
  /** @type {{ what?: string }} */
  let { what = "data" } = $props();
</script>

<div class="text-center py-4" role="status" data-loading>
  <span class="spinner-border" aria-hidden="true"></span>
  <span class="visually-hidden">Loading {what}</span>
</div>

<style>
  .spinner-border {
    color: var(--owl-accent);
  }
</style>
