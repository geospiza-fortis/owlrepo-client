<script>
  import { track } from "#lib/analytics.js";
  import Button from "./ui/Button.svelte";
  import { onMount } from "svelte";

  /** @type {{ what?: string, retry?: () => void }} */
  let { what = "The data", retry } = $props();

  onMount(() => track("load_error", { what }));
</script>

<div class="alert alert-danger" role="alert">
  {what} could not be loaded.
  {#if retry}<Button onclick={retry}>Try again</Button>{:else}Please try again
    later.{/if}
</div>
