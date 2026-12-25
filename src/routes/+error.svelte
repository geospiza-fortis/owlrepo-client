<script>
  import { page } from "$app/state";
  import { dev } from "$app/env";
  import Seo from "#lib/components/Seo.svelte";
  import { track } from "#lib/analytics.js";
  import { onMount } from "svelte";

  onMount(() => track("load_error", { what: `Page ${page.status}` }));

  // only there during development
  let stack = $derived(
    page.error && "stack" in page.error ? page.error.stack : undefined,
  );
</script>

<Seo
  title="OwlRepo | {page.status}"
  description="An error occurred on OwlRepo."
  noindex={true}
  includeOg={false}
/>

<h1>{page.status}</h1>

<p>{page.error.message}</p>

{#if dev && stack}
  <pre>{stack}</pre>
{/if}
