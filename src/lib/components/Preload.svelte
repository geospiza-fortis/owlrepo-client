<script>
  // Starts a download with the page instead of after its scripts. The page has
  // to fetch the same address, or it is downloaded twice.
  let { href } = $props();
</script>

<svelte:head>
  <link rel="preload" {href} as="fetch" crossorigin="anonymous" />
</svelte:head>
