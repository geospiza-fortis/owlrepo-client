<script>
  import { onMount } from "svelte";
  import { browser } from "$app/env";
  import Settings from "./Settings.svelte";
  import Unprocessed from "./Unprocessed.svelte";
  import Batch from "./Batch.svelte";

  let tauri = $derived(browser && window.__TAURI__);

  onMount(async () => {
    // check the window for tauri, otherwise redirect
    if (!tauri) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      window.location.href = "/";
    }
  });

  // https://tauri.app/v1/guides/development/security/#tauri-api
  // TODO: save directory copy files into a new, directory, upload files
</script>

<svelte:head><title>OwlRepo | Screenshots</title></svelte:head>

<h1>Screenshots</h1>

{#if tauri}
  <Settings />
  <Unprocessed />
  <Batch />
{:else}
  <p>
    Download the owlrepo localhost client for this functionality, redirecting in
    3 seconds...
  </p>
{/if}
