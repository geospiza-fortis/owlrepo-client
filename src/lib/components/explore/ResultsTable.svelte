<script>
  import { isItem } from "#lib/charts.js";
  import { toSlug } from "#lib/slug.js";
  import { formatPrice } from "#lib/utils.js";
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
  const PRICE = /price|mean|median|average|std|spread|fence|^[pq]\d+$/;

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
          {#each row as cell, i}
            {#if cell && isItem(columns[i])}
              <td class="text-wrap">
                <a href="/items/{toSlug(String(cell))}">{cell}</a>
              </td>
            {:else if typeof cell === "number" && PRICE.test(columns[i])}
              <td title={cell.toLocaleString("en")}>{formatPrice(cell)}</td>
            {:else}
              <td>{cell ?? ""}</td>
            {/if}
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
