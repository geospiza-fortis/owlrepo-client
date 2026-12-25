<script>
  import { track } from "#lib/analytics.js";
  import { onMount } from "svelte";

  /** @type {{ what?: string }} */
  let { what = "The data" } = $props();

  onMount(() => track("load_error", { what }));
</script>

<div class="alert alert-danger" role="alert">
  {what} could not be loaded. Please try again later.
</div>
