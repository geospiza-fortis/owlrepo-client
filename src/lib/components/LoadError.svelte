<script>
  /** @type {{ what?: string }} */
  let { what = "The data" } = $props();
</script>

<div class="alert alert-danger" role="alert">
  {what} could not be loaded. Please try again later.
</div>
