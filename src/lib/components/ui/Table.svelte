<script>
  /**
   * @type {{ look?: "page" | "scroll" | "card", children: import("svelte").Snippet }}
   * "scroll" is for many rows and columns in a small space, "card" for the
   * colored cards of Home.
   */
  let { look = "page", children } = $props();
</script>

{#if look === "card"}
  <table class="table table-sm table-hover">{@render children()}</table>
{:else}
  <div class="table-responsive" class:scroll={look === "scroll"}>
    <table
      class="table table-dark table-striped table-hover"
      class:table-sm={look === "scroll"}
    >
      {@render children()}
    </table>
  </div>
{/if}

<style>
  .scroll {
    max-height: 400px;
    border: 1px solid var(--owl-line);
    border-radius: 4px;
  }
  .scroll > table {
    margin-bottom: 0;
  }
  .scroll :global(thead) {
    position: sticky;
    top: 0;
    z-index: 1;
  }
  .scroll :global(td) {
    overflow: hidden;
    max-width: 300px;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  @media (max-width: 575.98px) {
    .table :global(:is(th, td)) {
      padding-inline: 0.25rem;
    }
  }
</style>
