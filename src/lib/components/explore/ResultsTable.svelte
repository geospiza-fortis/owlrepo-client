<script>
  import Table from "../ui/Table.svelte";

  /**
   * @typedef {Object} Props
   * @property {any} [columns]
   * @property {any} [rows]
   * @property {any} [error]
   */

  /** @type {Props} */
  let { columns = null, rows = null, error = null } = $props();

  const MAX_DISPLAY_ROWS = 500;

  let displayRows = $derived(
    rows && rows.length > MAX_DISPLAY_ROWS
      ? rows.slice(0, MAX_DISPLAY_ROWS)
      : rows,
  );
  let truncated = $derived(rows && rows.length > MAX_DISPLAY_ROWS);
</script>

{#if error}
  <div class="alert alert-danger mt-2">
    <strong>Error:</strong>
    {error}
  </div>
{:else if columns && rows}
  <div class="results-info text-muted mb-1">
    {rows.length} row{rows.length !== 1 ? "s" : ""}
    {#if truncated}
      (showing first {MAX_DISPLAY_ROWS})
    {/if}
  </div>
  <Table look="scroll">
    <thead>
      <tr>
        {#each columns as col}
          <th>{col}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each displayRows as row}
        <tr>
          {#each row as cell}
            <td>{cell ?? ""}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </Table>
{/if}

<style>
  .results-info {
    font-size: 0.85em;
  }
</style>
