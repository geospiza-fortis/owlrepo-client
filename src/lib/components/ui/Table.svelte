<script>
  /** @type {{ children: import("svelte").Snippet }} */
  let { children } = $props();
</script>

<div class="table-responsive">
  <table class="table table-dark table-striped table-hover">
    {@render children()}
  </table>
</div>

<style>
  @media (max-width: 575.98px) {
    .table :global(:is(th, td)) {
      padding-inline: 0.25rem;
    }
  }
</style>
