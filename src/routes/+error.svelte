<script>
  import { page } from "$app/state";
  import { dev } from "$app/env";
  import Seo from "#lib/components/Seo.svelte";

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

<style>
  h1,
  p {
    margin: 0 auto;
  }
  h1 {
    font-size: 2.8em;
    font-weight: 700;
    margin: 0 0 0.5em 0;
  }
  p {
    margin: 1em auto;
  }
  @media (min-width: 480px) {
    h1 {
      font-size: 4em;
    }
  }
</style>
