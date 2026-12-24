<script>
  import Button from "#lib/components/ui/Button.svelte";
  import Fold from "#lib/components/ui/Fold.svelte";
  let { schema = {} } = $props();

  let expanded = $state(false);
  let expandedTables = $state({});

  // Only show the convenience views, not the underlying tables they alias
  const VIEW_NAMES = new Set(["items", "listing"]);
  let filteredSchema = $derived(
    Object.entries(schema).filter(([name]) => VIEW_NAMES.has(name)),
  );

  function toggleTable(name) {
    expandedTables[name] = !expandedTables[name];
  }
</script>

<div class="mb-3">
  <Button {expanded} onclick={() => (expanded = !expanded)}>
    {expanded ? "Hide" : "Show"} Schema
  </Button>

  {#if expanded}
    <div class="schema-panel mt-2">
      {#each filteredSchema as [table, columns]}
        <div class="schema-table">
          <Fold
            open={!!expandedTables[table]}
            onclick={() => toggleTable(table)}
          >
            <strong>{table}</strong>
            <span class="text-muted ms-1">({columns.length} cols)</span>
          </Fold>
          {#if expandedTables[table]}
            <ul class="list-unstyled ms-3 mb-0">
              {#each columns as col}
                <li class="schema-col">
                  <code class="text-info">{col.name}</code>
                  <span class="text-muted ms-1">{col.type}</span>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .schema-panel {
    font-size: 0.85em;
    border: 1px solid var(--owl-line);
    border-radius: 4px;
    padding: 0.5rem;
    max-height: 250px;
    overflow-y: auto;
  }
  .schema-table {
    margin-bottom: 0.25rem;
  }
  .schema-col {
    font-size: 0.9em;
    padding: 1px 0;
  }
</style>
